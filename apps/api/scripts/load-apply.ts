// The job apply load test (apply-profile-image U1, R10): N applications sent at the same moment to staging, then the
// outbox watched until n8n has been told of every one.
//
//   cd apps/api && pnpm exec tsx scripts/load-apply.ts --base-url <staging api url> --applications 1000 \
//       [--workers 200] [--drain-minutes 20] [--report <file.json>]
//
// Staging only (load-worker.ts's guards: a staging api host, never a production database host). Reads
// STAGING_API_TOKEN_SECRET and STAGING_AUTH_DATABASE_URL, or the staging secrets through gcloud. The per-IP limit
// (120 writes a minute) would refuse most of a burst from one machine: set RATE_LIMIT_EXEMPT_IPS on staging to this
// machine's address for the run (a 429 fails the run and says so). The per-worker limit (30 an hour) is kept: the
// applications are spread over --workers active workers and as many throw-away jobs as needed (zohoId
// `load-apply-<run>-<n>`), at most one application per worker per job.
//
// Each request behaves as the dashboard's Apply does (U2): a 503 (shedding: "busy, retry") is retried after its
// Retry-After plus up to 2 s of jitter, until the application is saved or --give-up-seconds have passed. The verdict
// is whether every application was saved, and how long the last one took.
//
// Afterwards the script waits for every JobApplicationSubmitted event of the run to leave PENDING/PROCESSING (staging's
// webhook is `off` or a test workflow: never the live one), then deletes its jobs (their applications go with them).
// If the outbox has not drained in --drain-minutes it leaves them and prints the cleanup, because deleting an
// application before its event is sent turns that event DEAD (an alert). Exit 0 only when every threshold passes.
import { writeFile } from 'node:fs/promises'
import { createDb, type Db } from '../src/platform/persistence/db'
import { JOB_APPLICATION_SUBMITTED } from '../src/modules/worker/domain/events'
import { guardTargets, mint, secret } from './load-worker'

// ---- Options, the plan and the verdict (pure, tested) ------------------------------------

export interface ApplyLoadOptions {
  baseUrl: string
  applications: number
  workers: number
  drainMinutes: number
  /** A request still refused after this long counts as failed (the dialog's limit). */
  giveUpSeconds: number
  report?: string
}

export function parseApplyArgs(argv: readonly string[]): ApplyLoadOptions {
  const flag = (name: string): string | undefined => {
    const i = argv.indexOf(`--${name}`)
    return i >= 0 ? argv[i + 1] : undefined
  }
  const num = (name: string, dflt: number, min: number, max: number): number => {
    const raw = flag(name)
    const n = raw === undefined ? dflt : Number(raw)
    if (!Number.isInteger(n) || n < min || n > max) throw new Error(`--${name} must be an integer from ${min} to ${max}`)
    return n
  }
  const baseUrl = flag('base-url')
  if (!baseUrl) throw new Error('--base-url is required')
  return { baseUrl: baseUrl.replace(/\/+$/, ''), applications: num('applications', 1000, 1, 5000), workers: num('workers', 200, 1, 5000), drainMinutes: num('drain-minutes', 20, 1, 120), giveUpSeconds: num('give-up-seconds', 90, 5, 600), report: flag('report') }
}

/** The wait before the next try after a 503: its Retry-After (seconds; 1 when absent or junk) plus the jitter. */
export function retryDelayMs(retryAfter: string | null, jitter01: number): number {
  const s = Number(retryAfter)
  return (Number.isFinite(s) && s > 0 ? Math.min(s, 30) : 1) * 1000 + Math.round(jitter01 * 2000)
}

/** One application per (worker, job): worker i applies to jobs 0..k. Jobs needed so no worker exceeds the hourly limit. */
export function planApplications(applications: number, workers: number, perWorkerLimit: number): { jobs: number; pairs: { worker: number; job: number }[] } {
  const jobs = Math.ceil(applications / workers)
  if (jobs > perWorkerLimit) throw new Error(`${applications} applications over ${workers} workers is ${jobs} each, above the limit of ${perWorkerLimit} an hour: use more workers`)
  const pairs: { worker: number; job: number }[] = []
  for (let n = 0; n < applications; n++) pairs.push({ worker: n % workers, job: Math.floor(n / workers) })
  return { jobs, pairs }
}

export interface ApplyLoadResult {
  /** The final answer of each application (after its retries). */
  status: Record<string, number>
  /** Per saved application: from its first try to its 201, retries included. */
  latencyMs: number[]
  /** 503s answered along the way (each retried). */
  retried: number
  /** From the burst's start to the last 201. */
  lastAcceptedMs: number
  drained: boolean
  drainSeconds: number | null
  outbox: Record<string, number>
}

export function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]!
}

export interface ApplyThreshold {
  name: string
  value: string
  pass: boolean
}

export function evaluateApply(r: ApplyLoadResult, applications: number): { rows: ApplyThreshold[]; pass: boolean } {
  const sorted = [...r.latencyMs].sort((a, b) => a - b)
  const created = r.status['201'] ?? 0
  const limited = r.status['429'] ?? 0
  const serverErrors = Object.entries(r.status).filter(([s]) => s.startsWith('5') || s === 'network').reduce((n, [, c]) => n + c, 0)
  const rows: ApplyThreshold[] = [
    { name: 'every application accepted (201)', value: `${created}/${applications}`, pass: created === applications },
    { name: 'no 429 (RATE_LIMIT_EXEMPT_IPS set for this machine?)', value: String(limited), pass: limited === 0 },
    { name: 'none still refused or failed after its retries', value: `${serverErrors} (503s retried on the way: ${r.retried})`, pass: serverErrors === 0 },
    { name: 'the last application saved within 90 s of the burst', value: `${(r.lastAcceptedMs / 1000).toFixed(1)} s (per application, retries included: median ${percentile(sorted, 50)} ms, p95 ${percentile(sorted, 95)} ms)`, pass: created === applications && r.lastAcceptedMs <= 90_000 },
    { name: 'outbox drained (every notice sent or given up)', value: r.drained ? `${r.drainSeconds} s` : 'not within the limit', pass: r.drained },
    { name: 'no notice DEAD', value: String(r.outbox.DEAD ?? 0), pass: (r.outbox.DEAD ?? 0) === 0 },
  ]
  return { rows, pass: rows.every((x) => x.pass) }
}

// ---- The run (network, staging database) -----------------------------------------------

async function outboxStates(db: Db, applicationIds: readonly string[]): Promise<Record<string, number>> {
  const rows = await db.$queryRaw<{ status: string; n: bigint }[]>`
    SELECT status::text, count(*) AS n FROM outbox_events
     WHERE type = ${JOB_APPLICATION_SUBMITTED} AND payload->>'applicationId' = ANY(${applicationIds as string[]})
     GROUP BY status`
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]))
}

async function main(): Promise<void> {
  const opts = parseApplyArgs(process.argv.slice(2))
  const dbUrl = secret('AUTH_DATABASE_URL')
  const problems = guardTargets(opts.baseUrl, dbUrl)
  if (problems.length) {
    console.error(`load-apply: refusing to run:\n  ${problems.join('\n  ')}`)
    process.exit(2)
  }
  const key = new TextEncoder().encode(secret('API_TOKEN_SECRET'))
  if (key.byteLength < 32) throw new Error('the token secret is shorter than 32 characters')
  const db = createDb(dbUrl, { poolSize: 2, poolTimeoutS: 30 })
  const run = Date.now().toString(36)
  try {
    const rows = await db.$queryRaw<{ id: string }[]>`SELECT u.id FROM users u JOIN worker_profiles p ON p."userId" = u.id WHERE u.role = 'WORKER' AND u.status = 'ACTIVE' ORDER BY u."createdAt" LIMIT ${opts.workers}`
    if (rows.length === 0) throw new Error('staging has no active worker with a profile')
    const plan = planApplications(opts.applications, rows.length, 30)
    const jobIds: string[] = []
    for (let j = 0; j < plan.jobs; j++) {
      jobIds.push((await db.job.create({ data: { zohoId: `load-apply-${run}-${j}`, status: 'Load test', recruitmentTitle: `Load test ${run}`, active: true }, select: { id: true } })).id)
    }
    const tokens = await Promise.all(rows.map((r) => mint(r.id, key, 600)))
    console.log(`load-apply: ${opts.baseUrl}, ${opts.applications} applications at once over ${rows.length} workers and ${plan.jobs} job(s) (run ${run})`)

    const status: Record<string, number> = {}
    const latencyMs: number[] = []
    const applicationIds: string[] = []
    let retried = 0
    let lastAcceptedMs = 0
    const started = Date.now()
    const record = (k: string | number) => void (status[k] = (status[k] ?? 0) + 1)
    await Promise.all(
      plan.pairs.map(async ({ worker, job }) => {
        const t0 = Date.now()
        for (;;) {
          let res: Response
          try {
            res = await fetch(`${opts.baseUrl}/v1/worker/jobs/${jobIds[job]}/applications`, { method: 'POST', headers: { authorization: `Bearer ${tokens[worker]}`, 'content-type': 'application/json' }, body: '{}' })
          } catch {
            return record('network')
          }
          if (res.status === 201) {
            latencyMs.push(Date.now() - t0)
            lastAcceptedMs = Math.max(lastAcceptedMs, Date.now() - started)
            applicationIds.push(((await res.json()) as { applicationId: string }).applicationId)
            return record(201)
          }
          await res.body?.cancel()
          const wait = retryDelayMs(res.headers.get('retry-after'), Math.random())
          if (res.status !== 503 || Date.now() - t0 + wait > opts.giveUpSeconds * 1000) return record(res.status)
          retried++
          await new Promise((r) => setTimeout(r, wait))
        }
      }),
    )
    console.log(`done in ${((Date.now() - started) / 1000).toFixed(1)} s: ${JSON.stringify(status)}, 503s retried ${retried}, last saved at ${(lastAcceptedMs / 1000).toFixed(1)} s`)

    const drainStart = Date.now()
    let outbox: Record<string, number> = {}
    let drained = false
    while (Date.now() - drainStart < opts.drainMinutes * 60_000) {
      outbox = await outboxStates(db, applicationIds)
      if (!(outbox.PENDING || outbox.PROCESSING)) {
        drained = true
        break
      }
      console.log(`outbox: ${JSON.stringify(outbox)}`)
      await new Promise((r) => setTimeout(r, 10_000))
    }
    const result: ApplyLoadResult = { status, latencyMs, retried, lastAcceptedMs, drained, drainSeconds: drained ? Math.round((Date.now() - drainStart) / 1000) : null, outbox }
    const verdict = evaluateApply(result, opts.applications)
    for (const r of verdict.rows) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}: ${r.value}`)

    if (drained) {
      await db.job.deleteMany({ where: { zohoId: { startsWith: `load-apply-${run}-` } } })
      console.log('cleanup: the run\'s jobs and applications deleted')
    } else {
      console.log(`cleanup NOT done (the outbox has not drained): once it has, DELETE FROM jobs WHERE "zohoId" LIKE 'load-apply-${run}-%' on staging`)
    }
    if (opts.report) {
      const sorted = [...latencyMs].sort((a, b) => a - b)
      await writeFile(opts.report, JSON.stringify({ run, options: opts, workers: rows.length, jobs: plan.jobs, status, retried, lastAcceptedMs, latency: { median: percentile(sorted, 50), p95: percentile(sorted, 95), max: sorted[sorted.length - 1] ?? 0 }, drained, drainSeconds: result.drainSeconds, outbox, thresholds: verdict.rows, pass: verdict.pass }, null, 2))
      console.log(`report: ${opts.report}`)
    }
    process.exitCode = verdict.pass ? 0 : 1
  } finally {
    await db.$disconnect()
  }
}

const entry = process.argv[1] ?? ''
if (/load-apply\.ts$/.test(entry)) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  })
}

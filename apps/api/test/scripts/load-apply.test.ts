// The job apply load script's pure parts (apply-profile-image U1, R10): arguments, the plan that keeps every worker
// under the hourly limit with one application per job, and the verdict. No network.
import { describe, expect, it } from 'vitest'
import { evaluateApply, parseApplyArgs, percentile, planApplications, retryDelayMs } from '../../scripts/load-apply'

describe('parseApplyArgs', () => {
  it('needs a base URL; defaults to 1,000 applications over 200 workers', () => {
    expect(() => parseApplyArgs([])).toThrow(/base-url/)
    expect(parseApplyArgs(['--base-url', 'https://api-staging.test/'])).toMatchObject({ baseUrl: 'https://api-staging.test', applications: 1000, workers: 200, drainMinutes: 20, giveUpSeconds: 90 })
    expect(() => parseApplyArgs(['--base-url', 'https://x', '--applications', '0'])).toThrow(/applications/)
  })
})

describe('planApplications', () => {
  it('spreads the applications so no worker applies twice to a job or above the limit', () => {
    const { jobs, pairs } = planApplications(1000, 200, 30)
    expect(jobs).toBe(5)
    expect(pairs).toHaveLength(1000)
    expect(new Set(pairs.map((p) => `${p.worker}:${p.job}`)).size).toBe(1000)
    const perWorker = new Map<number, number>()
    for (const p of pairs) perWorker.set(p.worker, (perWorker.get(p.worker) ?? 0) + 1)
    expect(Math.max(...perWorker.values())).toBe(5)
  })
  it('refuses a plan above the hourly limit', () => {
    expect(() => planApplications(1000, 10, 30)).toThrow(/use more workers/)
  })
})

describe('evaluateApply', () => {
  const good = { status: { '201': 3 }, latencyMs: [100, 200, 300], retried: 5, lastAcceptedMs: 20_000, drained: true, drainSeconds: 40, outbox: { DONE: 3 } }
  it('passes a clean run', () => {
    expect(evaluateApply(good, 3).pass).toBe(true)
    expect(percentile([100, 200, 300], 95)).toBe(300)
  })
  it('fails on a 429, a 5xx, a slow p95, an outbox not drained, or a DEAD notice', () => {
    expect(evaluateApply({ ...good, status: { '201': 2, '429': 1 } }, 3).rows.find((r) => r.name.startsWith('no 429'))?.pass).toBe(false)
    expect(evaluateApply({ ...good, status: { '201': 2, '503': 1 } }, 3).pass).toBe(false)
    expect(evaluateApply({ ...good, lastAcceptedMs: 120_000 }, 3).pass).toBe(false)
    expect(evaluateApply({ ...good, drained: false, drainSeconds: null }, 3).pass).toBe(false)
    expect(evaluateApply({ ...good, outbox: { DONE: 2, DEAD: 1 } }, 3).pass).toBe(false)
  })
})

describe('retryDelayMs', () => {
  it('waits the Retry-After seconds (1 when absent or junk, at most 30) plus up to 2 s of jitter', () => {
    expect(retryDelayMs('2', 0)).toBe(2000)
    expect(retryDelayMs('2', 1)).toBe(4000)
    expect(retryDelayMs(null, 0.5)).toBe(2000)
    expect(retryDelayMs('soon', 0)).toBe(1000)
    expect(retryDelayMs('600', 0)).toBe(30_000)
  })
})

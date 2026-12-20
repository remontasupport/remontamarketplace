// apply-profile-image U1 (D8): a job application, told to the n8n workflow the dashboard's Apply used to post to from
// the browser. The same fields (fullName, email, mobile, userId, zohoId), now multipart with the JPEG of the profile the
// worker saw as the file `profileImage`, plus `applicationId` and `eventId` (the idempotency key: a retry can deliver
// the same event twice). Built from the rows at send time: the outbox holds the application id only.
//
// Pace (thousands of applies at once): the dispatcher claims 20 events a poll per instance; this bulkhead lets only a
// few of them post at a time and makes the rest wait, then retry with the outbox's backoff (2-32 min, then DEAD + alert).
import type { FastifyBaseLogger } from 'fastify'
import { PermanentFailure } from '../../../platform/errors'
import type { SafeHttpClient } from '../../../platform/http/safe-http-client'
import { Bulkhead } from '../../../platform/load/bulkhead'
import type { OutboxEvent, OutboxHandler } from '../../../platform/outbox/outbox'
import { postWebhook } from '../../../platform/outbox/webhook'
import type { Db, Prisma } from '../../../platform/persistence/db'
import type { PhotoStore } from '../../registration/adapters/photo-store'
import { JOB_APPLICATION_SUBMITTED, jobApplicationSubmittedPayload } from '../domain/events'

/** Under the dispatcher's 15 s handler timeout, with room for the image read. */
const MULTIPART_TIMEOUT_MS = 12_000

const APPLICATION_SELECT = {
  id: true,
  workerId: true,
  profileImageKey: true,
  job: { select: { zohoId: true } },
} satisfies Prisma.JobApplicationSelect

export type WebhookApplication = Prisma.JobApplicationGetPayload<{ select: typeof APPLICATION_SELECT }>
export interface WebhookApplicant {
  firstName: string | null
  lastName: string | null
  mobile: string | null
  email: string
}

/**
 * The image's file name: the worker's name (`Sam Ng.jpeg`), with only letters, digits, spaces, hyphens, apostrophes and
 * dots kept, at most 100 characters; `profile.jpeg` when nothing is left.
 */
export function imageFileNameOf(fullName: string): string {
  const clean = fullName.normalize('NFC').replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 100).trim()
  return `${clean || 'profile'}.jpeg`
}

/** The text fields n8n receives (the workflow's contract; docs/worker/README.md). */
export function jobApplyFieldsOf(eventId: string, a: WebhookApplication, w: WebhookApplicant): Record<string, string> {
  return {
    fullName: [w.firstName, w.lastName].filter(Boolean).join(' '),
    email: w.email,
    mobile: w.mobile ?? '',
    userId: a.workerId,
    zohoId: a.job.zohoId,
    applicationId: a.id,
    eventId,
    event: JOB_APPLICATION_SUBMITTED,
  }
}

export interface JobApplyWebhookDeps {
  db: Db
  http: SafeHttpClient
  /** Absent (staging: `off`): the event completes with a warning, nothing is sent. */
  url: string | undefined
  /** The private bucket the image is in; absent: sent without the image. */
  bucket?: PhotoStore
  log: FastifyBaseLogger
  /** Posts in flight per instance (config JOB_APPLY_WEBHOOK_CONCURRENCY). */
  concurrency?: number
}

/** The image, or null when it is gone (the retention job, a manual delete). A store failure throws: the event retries. */
async function imageOf(deps: JobApplyWebhookDeps, key: string | null, eventId: string): Promise<Buffer | null> {
  if (!key || !deps.bucket) return null
  try {
    return await deps.bucket.read(key)
  } catch (err) {
    if ((await deps.bucket.inspect(key)) === null) {
      deps.log.warn({ eventId, reason: 'image-gone' }, 'job application image gone: sent without it')
      return null
    }
    throw err
  }
}

export function jobApplyWebhookHandler(deps: JobApplyWebhookDeps): OutboxHandler {
  const bulkhead = new Bulkhead({ name: 'job-apply-webhook', maxConcurrent: deps.concurrency ?? 4, maxQueue: 40, queueTimeoutMs: 10_000 })
  return async (event: OutboxEvent) => {
    const p = jobApplicationSubmittedPayload.safeParse(event.payload)
    if (!p.success) throw new PermanentFailure(`${event.type} ${event.id}: malformed payload`)
    if (!deps.url) {
      deps.log.warn({ eventId: event.id, applicationId: p.data.applicationId }, 'job apply webhook off: nothing sent')
      return
    }
    const url = deps.url
    await bulkhead.run(async () => {
      const application = await deps.db.jobApplication.findUnique({ where: { id: p.data.applicationId }, select: APPLICATION_SELECT })
      if (!application) throw new PermanentFailure(`job application ${p.data.applicationId} no longer exists`)
      const worker = await deps.db.user.findUnique({
        where: { id: application.workerId },
        select: { email: true, workerProfile: { select: { firstName: true, lastName: true, mobile: true } } },
      })
      if (!worker) throw new PermanentFailure(`worker ${application.workerId} no longer exists`)
      const form = new FormData()
      const fields = jobApplyFieldsOf(event.id, application, { email: worker.email, ...(worker.workerProfile ?? { firstName: null, lastName: null, mobile: null }) })
      for (const [k, v] of Object.entries(fields)) form.append(k, v)
      const image = await imageOf(deps, application.profileImageKey, event.id)
      if (image) form.append('profileImage', new Blob([new Uint8Array(image)], { type: 'image/jpeg' }), imageFileNameOf(fields.fullName ?? ''))
      await postWebhook(deps.http, url, form, 'job apply', { timeoutMs: MULTIPART_TIMEOUT_MS })
    })
  }
}

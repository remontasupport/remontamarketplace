// apply-profile-image U1: the job application told to n8n -- the fields the browser used to send, multipart with the
// profile JPEG as a file; without the image when it is gone; retried when the store or n8n fails; nothing when off;
// the 90-day image retention (report, then apply).
import { describe, expect, it, vi } from 'vitest'
import type { FastifyBaseLogger } from 'fastify'
import { applicationImageCutoff, applicationImageRetentionJob } from '../../src/modules/worker/application-image-retention.job'
import { JOB_APPLICATION_SUBMITTED } from '../../src/modules/worker/domain/events'
import { imageFileNameOf, jobApplyFieldsOf, jobApplyWebhookHandler, type WebhookApplication } from '../../src/modules/worker/outbox/job-apply-webhook'
import type { PhotoStore } from '../../src/modules/registration/adapters/photo-store'
import { PermanentFailure } from '../../src/platform/errors'
import type { HttpResult, SafeHttpClient } from '../../src/platform/http/safe-http-client'
import type { Db } from '../../src/platform/persistence/db'

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const application = (key: string | null = 'applications/wp_1/u.jpg'): WebhookApplication => ({ id: 'app_1', workerId: 'u_1', profileImageKey: key, job: { zohoId: 'z_1' } })
const worker = { email: 'sam@example.test', workerProfile: { firstName: 'Sam', lastName: 'Ng', mobile: '0400000000' } }

describe('jobApplyFieldsOf', () => {
  it('carries the fields the dashboard sent before, plus the application and event ids', () => {
    expect(jobApplyFieldsOf('ev_1', application(), { email: 'sam@example.test', firstName: 'Sam', lastName: 'Ng', mobile: null })).toEqual({
      fullName: 'Sam Ng',
      email: 'sam@example.test',
      mobile: '',
      userId: 'u_1',
      zohoId: 'z_1',
      applicationId: 'app_1',
      eventId: 'ev_1',
      event: JOB_APPLICATION_SUBMITTED,
    })
  })
})

describe('imageFileNameOf', () => {
  it("is the worker's name, cleaned; profile.jpeg when nothing is left", () => {
    expect(imageFileNameOf('Sam Ng')).toBe('Sam Ng.jpeg')
    expect(imageFileNameOf("  Zoë  O'Brien-Smith ")).toBe("Zoë O'Brien-Smith.jpeg")
    expect(imageFileNameOf('a/b\\c:"d"\r\n')).toBe('abcd.jpeg')
    expect(imageFileNameOf('..')).toBe('profile.jpeg')
    expect(imageFileNameOf('')).toBe('profile.jpeg')
    expect(imageFileNameOf('x'.repeat(300))).toBe(`${'x'.repeat(100)}.jpeg`)
  })
})

describe('jobApplyWebhookHandler', () => {
  const log = { warn: vi.fn() } as unknown as FastifyBaseLogger
  const event = { id: 'ev_1', type: JOB_APPLICATION_SUBMITTED, payload: { applicationId: 'app_1' }, attempts: 0 }
  const URL_ON = 'https://flows.example.test/apply'
  const OK = { ok: true, status: 200, data: undefined } as const
  const dbWith = (a: WebhookApplication | null, w: typeof worker | null = worker) =>
    ({ jobApplication: { findUnique: vi.fn(async () => a) }, user: { findUnique: vi.fn(async () => w) } }) as unknown as Db
  const httpAnswering = (result: HttpResult<undefined>) => {
    const request = vi.fn(async (_req: { body?: unknown; headers?: Record<string, string>; url: string }) => result)
    return { http: { request } as unknown as SafeHttpClient, request }
  }
  const bucketWith = (read: () => Promise<Buffer>, exists = true) => ({ read: vi.fn(read), inspect: vi.fn(async () => (exists ? { sizeBytes: 7, contentType: 'image/jpeg' } : null)) }) as unknown as PhotoStore
  const run = (o: { db?: Db; http: SafeHttpClient; url?: string | null; bucket?: PhotoStore; payload?: unknown }) =>
    jobApplyWebhookHandler({ db: o.db ?? dbWith(application()), http: o.http, url: o.url === null ? undefined : (o.url ?? URL_ON), bucket: o.bucket, log })({ ...event, payload: o.payload ?? event.payload } as never, new AbortController().signal)

  it('posts multipart: the fields, and the image as the file profileImage', async () => {
    const { http, request } = httpAnswering(OK)
    await run({ http, bucket: bucketWith(async () => JPEG) })
    const req = request.mock.calls[0]![0]
    expect(req.url).toBe(URL_ON)
    expect(req.headers).toBeUndefined() // fetch sets the multipart content type with its boundary
    const form = req.body as FormData
    expect(form.get('fullName')).toBe('Sam Ng')
    expect(form.get('zohoId')).toBe('z_1')
    expect(form.get('eventId')).toBe('ev_1')
    const file = form.get('profileImage') as File
    expect(file.type).toBe('image/jpeg')
    expect(file.name).toBe('Sam Ng.jpeg')
    expect(Buffer.from(await file.arrayBuffer())).toEqual(JPEG)
  })

  it('without an image key, or with the image gone, sends the fields alone', async () => {
    const a = httpAnswering(OK)
    await run({ http: a.http, db: dbWith(application(null)), bucket: bucketWith(async () => JPEG) })
    expect((a.request.mock.calls[0]![0].body as FormData).get('profileImage')).toBeNull()
    const b = httpAnswering(OK)
    await run({ http: b.http, bucket: bucketWith(async () => { throw new Error('404') }, false) })
    expect((b.request.mock.calls[0]![0].body as FormData).get('profileImage')).toBeNull()
  })

  it('retries when the image cannot be read but is there (the store is down), and when n8n answers 5xx', async () => {
    const { http, request } = httpAnswering(OK)
    const err = await run({ http, bucket: bucketWith(async () => { throw new Error('store timeout') }, true) }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(Error)
    expect(err).not.toBeInstanceOf(PermanentFailure)
    expect(request).not.toHaveBeenCalled()
    const e5 = await run({ http: httpAnswering({ ok: false, error: { kind: 'status', status: 503 } }).http }).catch((e: unknown) => e)
    expect(e5).not.toBeInstanceOf(PermanentFailure)
  })

  it('gives up on a 404 from n8n, a malformed payload, a deleted application or worker; sends nothing when off', async () => {
    await expect(run({ http: httpAnswering({ ok: false, error: { kind: 'status', status: 404 } }).http })).rejects.toBeInstanceOf(PermanentFailure)
    await expect(run({ http: httpAnswering(OK).http, payload: {} })).rejects.toBeInstanceOf(PermanentFailure)
    await expect(run({ http: httpAnswering(OK).http, db: dbWith(null) })).rejects.toBeInstanceOf(PermanentFailure)
    await expect(run({ http: httpAnswering(OK).http, db: dbWith(application(), null) })).rejects.toBeInstanceOf(PermanentFailure)
    const off = httpAnswering(OK)
    await run({ http: off.http, url: null })
    expect(off.request).not.toHaveBeenCalled()
  })

  it('posts at most `concurrency` at a time', async () => {
    let inFlight = 0
    let peak = 0
    const request = vi.fn(async () => {
      inFlight++
      peak = Math.max(peak, inFlight)
      await new Promise((r) => setTimeout(r, 5))
      inFlight--
      return OK
    })
    const handler = jobApplyWebhookHandler({ db: dbWith(application(null)), http: { request } as unknown as SafeHttpClient, url: URL_ON, log, concurrency: 2 })
    await Promise.all(Array.from({ length: 8 }, (_, i) => handler({ ...event, id: `ev_${i}` } as never, new AbortController().signal)))
    expect(request).toHaveBeenCalledTimes(8)
    expect(peak).toBe(2)
  })
})

describe('applicationImageRetentionJob (D9: 90 days)', () => {
  const now = new Date('2026-12-13T00:00:00Z')
  const signal = new AbortController().signal
  const log = { warn: vi.fn() }

  it('the cutoff is 90 days back', () => {
    expect(applicationImageCutoff(now).toISOString()).toBe('2026-09-14T00:00:00.000Z')
  })

  it('report counts only; apply deletes the api\'s own files first, then clears the key if unchanged', async () => {
    const count = vi.fn(async () => 3)
    const findMany = vi.fn(async () => [
      { id: 'a1', profileImageKey: 'applications/wp/1.jpg' },
      { id: 'a2', profileImageKey: 'documents/wp/x.pdf' },
    ])
    const updateMany = vi.fn(async () => ({ count: 1 }))
    const db = { jobApplication: { count, findMany, updateMany } } as unknown as Db
    const deleted: string[] = []
    const bucket = { delete: vi.fn(async (k: string) => void deleted.push(k)) } as unknown as PhotoStore

    const report = await applicationImageRetentionJob({ db, bucket, log, mode: 'report' }).run({ now, signal, watermark: null })
    expect(report.summary).toMatchObject({ mode: 'report', due: 3 })
    expect(bucket.delete).not.toHaveBeenCalled()

    const applied = await applicationImageRetentionJob({ db, bucket, log, mode: 'apply' }).run({ now, signal, watermark: null })
    expect(applied.summary).toMatchObject({ mode: 'apply', candidates: 2, deleted: 2, failed: 0 })
    expect(deleted).toEqual(['applications/wp/1.jpg']) // a key outside applications/ is cleared, never deleted
    expect(updateMany).toHaveBeenCalledWith({ where: { id: 'a1', profileImageKey: 'applications/wp/1.jpg' }, data: { profileImageKey: null } })
  })
})

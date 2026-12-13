// apply-profile-image U1 on PostGIS: the dashboard Apply through the real pipeline and transactions, the bucket in
// memory. The application and its outbox event together; the image moved to `applications/`; a double apply queues one
// notice; a withdrawn application applied again queues another; the image is best-effort; 404/409; impersonation;
// the audit row. Runs only when TEST_DATABASE_URL points at localhost (CI's API Quality job).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { applicationImageKey } from '../../src/modules/worker/application/job-applications'
import { JOB_APPLICATION_SUBMITTED } from '../../src/modules/worker/domain/events'
import { stagingKey } from '../../src/modules/registration/domain/photo-upload'
import { InMemoryPhotoStore } from '../registration/fakes'
import { workerHarness, type WorkerHarness } from './harness'

const url = process.env.TEST_DATABASE_URL
const local = !!url && /@(localhost|127\.0\.0\.1)[:/]/.test(url)
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1])
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])

describe.skipIf(!local)('apply-profile-image U1: the job apply on PostGIS', () => {
  let h: WorkerHarness
  const bucket = new InMemoryPhotoStore()
  const photos = { bucket, publicBaseUrl: 'https://storage.test', ipHashSecret: 'x'.repeat(32), blob: { delete: async () => undefined } }
  const ZOHO = 'zoho-apply-test-1'
  let jobId = ''
  let inactiveId = ''
  const headers = (userId: string, impersonator?: string) => ({ 'x-test-principal': `${userId}:WORKER${impersonator ? `:${impersonator}` : ''}` })
  const apply = (body: object = {}, opts: { job?: string; user?: string; impersonator?: string } = {}) =>
    h.t.fastify.inject({ method: 'POST', url: `/v1/worker/jobs/${opts.job ?? jobId}/applications`, headers: headers(opts.user ?? h.a.userId, opts.impersonator), payload: body })
  const upload = async (data: Buffer, contentType: string) => {
    const t = await h.t.fastify.inject({ method: 'POST', url: '/v1/worker/service-documents/tickets', headers: headers(h.a.userId), payload: { contentType, sizeBytes: data.byteLength } })
    expect(t.statusCode, t.body).toBe(201)
    const uploadId = t.json().uploadId as string
    bucket.putAsBrowser(stagingKey(uploadId), data, contentType)
    return uploadId
  }
  const events = async (applicationId: string) =>
    (await h.db.outboxEvent.findMany({ where: { type: JOB_APPLICATION_SUBMITTED }, select: { payload: true } })).filter((e) => (e.payload as { applicationId?: string }).applicationId === applicationId)

  beforeAll(async () => {
    h = await workerHarness('worker-job-apply.test', { photos })
    await h.db.job.deleteMany({ where: { zohoId: { startsWith: 'zoho-apply-test-' } } })
    jobId = (await h.db.job.create({ data: { zohoId: ZOHO, status: 'Recruitment', recruitmentTitle: 'Harness job', active: true }, select: { id: true } })).id
    inactiveId = (await h.db.job.create({ data: { zohoId: 'zoho-apply-test-2', status: 'Recruitment End', active: false }, select: { id: true } })).id
  }, 60_000)
  afterAll(async () => {
    await h?.db.job.deleteMany({ where: { zohoId: { startsWith: 'zoho-apply-test-' } } })
    await h?.close()
  })
  beforeEach(async () => {
    await h.db.jobApplication.deleteMany({ where: { jobId } })
  })

  it('with an image: 201, the application PENDING with the moved image, one outbox event and one audit row', async () => {
    const uploadId = await upload(JPEG, 'image/jpeg')
    const since = new Date()
    const res = await apply({ imageUploadId: uploadId })
    expect(res.statusCode, res.body).toBe(201)
    const body = res.json() as { applicationId: string; status: string; imageAttached: boolean }
    expect(body).toMatchObject({ status: 'PENDING', imageAttached: true })
    const row = await h.db.jobApplication.findUniqueOrThrow({ where: { id: body.applicationId } })
    expect(row).toMatchObject({ jobId, workerId: h.a.userId, status: 'PENDING', profileImageKey: applicationImageKey(h.a.profileId, uploadId) })
    expect(bucket.objects.has(applicationImageKey(h.a.profileId, uploadId))).toBe(true)
    expect(bucket.objects.has(stagingKey(uploadId))).toBe(false)
    expect(await events(body.applicationId)).toHaveLength(1)
    const audits = await h.db.auditLog.findMany({ where: { userId: h.a.userId, action: 'JOB_APPLICATION', createdAt: { gte: since } }, select: { metadata: true } })
    expect(audits.map((a) => a.metadata)).toEqual([expect.objectContaining({ jobId, applicationId: body.applicationId, imageAttached: true, queued: true })])
  })

  it('applying twice (a double click, a retry) queues one notice; an image the first lacked is attached, a second one deleted', async () => {
    const first = (await apply()).json() as { applicationId: string }
    const u1 = await upload(JPEG, 'image/jpeg')
    const second = await apply({ imageUploadId: u1 })
    expect(second.statusCode, second.body).toBe(201)
    expect(second.json()).toMatchObject({ applicationId: first.applicationId, imageAttached: true })
    expect(await events(first.applicationId)).toHaveLength(1)
    expect((await h.db.jobApplication.findUniqueOrThrow({ where: { id: first.applicationId } })).profileImageKey).toBe(applicationImageKey(h.a.profileId, u1))
    const u2 = await upload(JPEG, 'image/jpeg')
    const third = await apply({ imageUploadId: u2 })
    expect(third.json()).toMatchObject({ applicationId: first.applicationId, imageAttached: false })
    expect((await h.db.jobApplication.findUniqueOrThrow({ where: { id: first.applicationId } })).profileImageKey).toBe(applicationImageKey(h.a.profileId, u1))
    expect(bucket.objects.has(applicationImageKey(h.a.profileId, u2))).toBe(false) // no file left that no row names
  })

  it('a withdrawn application applied again with a new image: the new key, the old file deleted', async () => {
    const u1 = await upload(JPEG, 'image/jpeg')
    const first = (await apply({ imageUploadId: u1 })).json() as { applicationId: string }
    await h.db.jobApplication.update({ where: { id: first.applicationId }, data: { status: 'WITHDRAWN' } })
    const u2 = await upload(JPEG, 'image/jpeg')
    expect((await apply({ imageUploadId: u2 })).json()).toMatchObject({ imageAttached: true })
    expect((await h.db.jobApplication.findUniqueOrThrow({ where: { id: first.applicationId } })).profileImageKey).toBe(applicationImageKey(h.a.profileId, u2))
    expect(bucket.objects.has(applicationImageKey(h.a.profileId, u1))).toBe(false)
    expect(await events(first.applicationId)).toHaveLength(2)
  })

  it('two first applies at the same moment: one row, one notice, both 201', async () => {
    const [x, y] = await Promise.all([apply(), apply()])
    expect([x.statusCode, y.statusCode]).toEqual([201, 201])
    expect(x.json().applicationId).toBe(y.json().applicationId)
    expect(await h.db.jobApplication.count({ where: { jobId, workerId: h.a.userId } })).toBe(1)
    expect(await events(x.json().applicationId)).toHaveLength(1)
  })

  it('a withdrawn application applied again is PENDING once more and queues a new notice', async () => {
    const first = (await apply()).json() as { applicationId: string }
    await h.db.jobApplication.update({ where: { id: first.applicationId }, data: { status: 'WITHDRAWN' } })
    const again = await apply()
    expect(again.statusCode, again.body).toBe(201)
    expect((await h.db.jobApplication.findUniqueOrThrow({ where: { id: first.applicationId } })).status).toBe('PENDING')
    expect(await events(first.applicationId)).toHaveLength(2)
  })

  it('the image is best-effort: not a JPEG, or never uploaded, and the application still goes through without it', async () => {
    const png = await upload(PNG, 'image/png')
    const res = await apply({ imageUploadId: png })
    expect(res.statusCode, res.body).toBe(201)
    expect(res.json().imageAttached).toBe(false)
    expect((await h.db.jobApplication.findUniqueOrThrow({ where: { id: res.json().applicationId } })).profileImageKey).toBeNull()
    await h.db.jobApplication.deleteMany({ where: { jobId } })
    const missing = await apply({ imageUploadId: '7d1c1f0e-1111-4c1c-9c1c-1c1c1c1c1c1c' })
    expect(missing.statusCode, missing.body).toBe(201)
    expect(missing.json().imageAttached).toBe(false)
  })

  it('an unknown job is 404 and an inactive one 409; nothing is written', async () => {
    expect((await apply({}, { job: 'cmnojob00000000000000000000' })).statusCode).toBe(404)
    expect((await apply({}, { job: inactiveId })).statusCode).toBe(409)
    expect(await h.db.jobApplication.count({ where: { workerId: h.a.userId } })).toBe(0)
  })

  it('refused while an admin impersonates the worker, for a WORKER without a profile, and for an unknown field', async () => {
    expect((await apply({}, { impersonator: 'admin_1' })).statusCode).toBe(403)
    expect((await apply({}, { user: h.orphan.userId })).statusCode).toBe(404)
    expect((await apply({ jobId: 'x' })).statusCode).toBe(400)
    expect(await h.db.jobApplication.count({ where: { jobId } })).toBe(0)
  })
})

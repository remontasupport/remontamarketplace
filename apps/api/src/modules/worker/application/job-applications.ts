// apply-profile-image U1 (D8): the dashboard Apply. The application and the outbox event that tells n8n are written in
// one transaction, so the answer takes milliseconds whatever n8n is doing, and an application is never saved without its
// notice (or the reverse). The profile JPEG was uploaded by the worker document ticket; it is checked (a JPEG, at most
// 4 MB) and moved to `applications/<profileId>/<uploadId>.jpg`. The image is best-effort (D7): any problem with it is
// logged and the application goes ahead without it.
import { APPLICATION_IMAGE_MAX_BYTES, JOB_APPLICATION, type ApplyForJobBody, type JobApplicationView } from '@remonta/api-contract'
import type { FastifyBaseLogger } from 'fastify'
import type { Principal } from '../../../platform/auth/authenticator'
import type { AuditRecorder } from '../../../platform/audit'
import { ApiError } from '../../../platform/errors'
import { enqueue } from '../../../platform/outbox/outbox'
import { Prisma, writeTransaction, type Db, type Tx } from '../../../platform/persistence/db'
import type { PhotoStore } from '../../registration/adapters/photo-store'
import { JOB_APPLICATION_SUBMITTED } from '../domain/events'
import { profileNotFound } from './own-profile'
import { documentKey, stageDocument, type StageRules } from './service-documents'

export const APPLICATIONS_PREFIX = 'applications/'
export const JOB_NOT_FOUND = 'This job is no longer available.'
export const JOB_INACTIVE = 'This job is no longer active.'
export const APPLY_NOT_WHILE_IMPERSONATING = 'An admin cannot apply for a job on behalf of a worker.'

export const APPLICATION_IMAGE_RULES: StageRules = {
  maxBytes: APPLICATION_IMAGE_MAX_BYTES,
  only: ['image/jpeg'],
  field: 'imageUploadId',
  tooLarge: 'The profile image is too large.',
  notAccepted: 'The profile image must be a JPEG.',
  prefix: APPLICATIONS_PREFIX,
}

export interface ApplyDeps {
  db: Db
  now: Date
  /** The private bucket; absent (a local run without it): the application goes without the image. */
  bucket?: PhotoStore
  log: FastifyBaseLogger
  audit: AuditRecorder
}

/** The key the image of this upload has once moved (a confirm retried after the move finds it here). */
export const applicationImageKey = (profileId: string, uploadId: string): string => documentKey(profileId, uploadId, 'image/jpeg', APPLICATIONS_PREFIX)

/** Moves the uploaded image into the worker's applications folder (`moved`: by this call); null (logged) when it cannot be used. */
async function stageImage(deps: ApplyDeps, profileId: string, uploadId: string, userId: string): Promise<{ key: string; moved: boolean } | null> {
  if (!deps.bucket) {
    deps.log.warn({ userId, uploadId }, 'job application image skipped: no bucket configured')
    return null
  }
  try {
    const staged = await stageDocument(deps.bucket, uploadId, profileId, deps.log, APPLICATION_IMAGE_RULES)
    if (staged) return { key: staged.key, moved: true }
    // Nothing at the ticket's key: never uploaded, or a retry after an earlier call moved it.
    const key = applicationImageKey(profileId, uploadId)
    if (await deps.bucket.inspect(key)) return { key, moved: false }
    deps.log.warn({ userId, uploadId, reason: 'not-uploaded' }, 'job application image missing: applying without it')
    return null
  } catch (err) {
    deps.log.warn({ userId, uploadId, err: err instanceof Error ? err.message : String(err) }, 'job application image refused: applying without it')
    return null
  }
}

/**
 * In the caller's transaction: the application is created, or a withdrawn one set back to PENDING, and the n8n notice
 * queued. An application already PENDING (a double click, a retry) queues nothing again and keeps its image (one it
 * lacked is attached). `unused`: the image file no row names any more, deleted after the commit, so none is left that
 * the retention job could never find.
 */
async function recordApplication(tx: Tx, input: { jobId: string; userId: string; imageKey: string | null; now: Date }): Promise<{ id: string; queued: boolean; unused: string | null }> {
  const [existing] = await tx.$queryRaw<{ id: string; status: string; profileImageKey: string | null }[]>`
    SELECT id, status::text, "profileImageKey" FROM job_applications WHERE "jobId" = ${input.jobId} AND "workerId" = ${input.userId} FOR UPDATE`
  const key = input.imageKey
  if (existing?.status === 'PENDING') {
    if (key && !existing.profileImageKey) await tx.jobApplication.update({ where: { id: existing.id }, data: { profileImageKey: key } })
    return { id: existing.id, queued: false, unused: key && existing.profileImageKey && key !== existing.profileImageKey ? key : null }
  }
  const row = existing
    ? await tx.jobApplication.update({ where: { id: existing.id }, data: { status: 'PENDING', ...(key ? { profileImageKey: key } : {}) }, select: { id: true } })
    : await tx.jobApplication.create({ data: { jobId: input.jobId, workerId: input.userId, status: 'PENDING', profileImageKey: key }, select: { id: true } })
  await enqueue(tx, { type: JOB_APPLICATION_SUBMITTED, payload: { applicationId: row.id } }, input.now)
  return { id: row.id, queued: true, unused: key && existing?.profileImageKey && key !== existing.profileImageKey ? existing.profileImageKey : null }
}

export async function applyForJob(deps: ApplyDeps, principal: Principal, jobId: string, body: ApplyForJobBody): Promise<JobApplicationView> {
  if (principal.impersonatorId) throw new ApiError(403, 'job apply while impersonating', { general: [APPLY_NOT_WHILE_IMPERSONATING] })
  const userId = principal.userId
  // The job and the profile first: no bucket call for a request that cannot be recorded.
  const [profile, job] = await Promise.all([
    deps.db.workerProfile.findUnique({ where: { userId }, select: { id: true } }),
    deps.db.job.findUnique({ where: { id: jobId }, select: { active: true } }),
  ])
  if (!profile) throw profileNotFound(principal, deps.log)
  if (!job) throw new ApiError(404, 'job not found', { general: [JOB_NOT_FOUND] })
  if (!job.active) throw new ApiError(409, 'job inactive', { general: [JOB_INACTIVE] })

  const image = body.imageUploadId ? await stageImage(deps, profile.id, body.imageUploadId, userId) : null
  const imageKey = image?.key ?? null
  const write = () =>
    writeTransaction(deps.db, async (tx) => {
      const out = await recordApplication(tx, { jobId, userId, imageKey, now: deps.now })
      await deps.audit.record(tx, { action: JOB_APPLICATION, userId, metadata: { jobId, applicationId: out.id, profileId: profile.id, imageAttached: imageKey !== null && out.unused !== imageKey, queued: out.queued } })
      return out
    })
  let out: { id: string; queued: boolean; unused: string | null }
  try {
    try {
      out = await write()
    } catch (err) {
      // Two first applies at once: one created the row, the other's insert met the unique key. Once more, it sees the row.
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err
      out = await write()
    }
  } catch (err) {
    // Not recorded: the moved image is nobody's file (no row names it, so the retention job would never find it).
    if (image?.moved && deps.bucket) await deps.bucket.delete(image.key).catch(() => undefined)
    throw err
  }
  if (out.unused && deps.bucket) await deps.bucket.delete(out.unused).catch((err: unknown) => deps.log.warn({ userId, err: err instanceof Error ? err.message : String(err) }, 'unused job application image not deleted'))
  const imageAttached = imageKey !== null && out.unused !== imageKey
  deps.log.info({ entry: 'worker.applyForJob', userId, jobId, applicationId: out.id, imageAttached, queued: out.queued }, 'job application saved')
  return { applicationId: out.id.slice(0, 40), status: 'PENDING', imageAttached }
}

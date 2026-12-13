// apply-profile-image U1 (D9): daily, the profile images of job applications last changed more than 90 days ago are
// deleted from the bucket and their key cleared; the application rows stay. APPLICATION_IMAGE_RETENTION=report (the
// default, the first release) only counts them; apply deletes. The file goes first: a failure after it leaves a key to a
// file that is gone, which the webhook handler already treats as "no image", never a file no row names.
import type { Job } from '../../platform/jobs/scheduler'
import type { Db } from '../../platform/persistence/db'
import type { PhotoStore } from '../registration/adapters/photo-store'
import { APPLICATIONS_PREFIX } from './application/job-applications'
import type { RetentionMode } from './document-version-retention.job'

export const APPLICATION_IMAGE_RETENTION_DAYS = 90

export function applicationImageCutoff(now: Date): Date {
  return new Date(now.getTime() - APPLICATION_IMAGE_RETENTION_DAYS * 86_400_000)
}

export interface ApplicationImageRetentionDeps {
  db: Db
  bucket: PhotoStore
  log: { warn(o: object, m: string): void }
  mode: RetentionMode
  batch?: number
}

export function applicationImageRetentionJob(deps: ApplicationImageRetentionDeps): Job {
  return {
    name: 'application-image-retention',
    everyMs: 24 * 3_600_000,
    timeoutMs: 10 * 60_000,
    async run({ now, signal }) {
      const before = applicationImageCutoff(now)
      const due = { profileImageKey: { not: null }, updatedAt: { lt: before } }
      if (deps.mode === 'report') return { summary: { mode: 'report', before: before.toISOString(), due: await deps.db.jobApplication.count({ where: due }) } }
      const rows = await deps.db.jobApplication.findMany({ where: due, select: { id: true, profileImageKey: true }, orderBy: { updatedAt: 'asc' }, take: deps.batch ?? 500 })
      let deleted = 0
      let failed = 0
      for (const row of rows) {
        if (signal.aborted) break
        const key = row.profileImageKey!
        try {
          // Only a key the api wrote; anything else is cleared, never passed to the bucket.
          if (key.startsWith(APPLICATIONS_PREFIX) && !key.includes('..')) await deps.bucket.delete(key)
          // Conditional: a re-apply since the read carries a new image, which stays.
          await deps.db.jobApplication.updateMany({ where: { id: row.id, profileImageKey: key }, data: { profileImageKey: null } })
          deleted++
        } catch (err) {
          failed++
          deps.log.warn({ job: 'application-image-retention', applicationId: row.id, err: err instanceof Error ? err.message : String(err) }, 'application image not deleted')
        }
      }
      return { summary: { mode: 'apply', before: before.toISOString(), candidates: rows.length, deleted, failed } }
    },
  }
}

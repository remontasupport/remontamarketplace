// apply-profile-image U1 (2026-12-13): the dashboard Apply on apps/api. The worker applies for a job with, optionally,
// the JPEG of their profile as shown in the Apply dialog, uploaded first by the worker document ticket
// (`createServiceDocumentTicket`, contentType image/jpeg). The application and an outbox event are saved together; the
// n8n webhook is the outbox's (paced, retried), so the answer never waits for n8n.
import * as z from 'zod'

/** The largest application image (D8): the browser keeps under it; the api refuses a larger one. */
export const APPLICATION_IMAGE_MAX_BYTES = 4 * 1024 * 1024
/** Per worker (D10): a real worker applies to a handful of jobs; this stops a script. */
export const APPLICATIONS_PER_HOUR = 30

/** A job's id (`jobs.id`, a cuid) as the job list gives it. */
export const jobParamsSchema = z.strictObject({ jobId: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/, 'Not a job id') })

export const applyForJobBodySchema = z.strictObject({
  /** The ticket's upload id of the profile JPEG; absent when the browser could not make one (the apply goes ahead). */
  imageUploadId: z.uuid().optional(),
})
export type ApplyForJobBody = z.output<typeof applyForJobBodySchema>

export const jobApplicationSchema = z.strictObject({
  applicationId: z.string().max(40),
  status: z.literal('PENDING'),
  /** Whether the profile image was received and kept with the application. */
  imageAttached: z.boolean(),
})
export type JobApplicationView = z.output<typeof jobApplicationSchema>

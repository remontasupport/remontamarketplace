// The outbox event a change of the Account Details flag produces (worker-zoho-sync U1, FR-1), declared once for the
// producer (persistCompletion) and the consumer (the n8n handler). Ids only: the handler reads the worker at send time.
import * as z from 'zod'

export const WORKER_ACCOUNT_DETAILS_CHANGED = 'WorkerAccountDetailsChanged'
export const workerAccountDetailsChangedPayload = z.object({ workerProfileId: z.string().min(1) })
export type WorkerAccountDetailsChangedPayload = z.infer<typeof workerAccountDetailsChangedPayload>

// apply-profile-image U1 (D8): a worker applied for a job (a new application, or one withdrawn and applied again). The
// handler reads the application, the worker and the job at send time and posts them, with the profile image, to n8n.
export const JOB_APPLICATION_SUBMITTED = 'JobApplicationSubmitted'
export const jobApplicationSubmittedPayload = z.object({ applicationId: z.string().min(1) })
export type JobApplicationSubmittedPayload = z.infer<typeof jobApplicationSubmittedPayload>

// document-expiry U1: a worker document that carries an expiry was recorded (compliance or service, a new file). The
// handler reads the row at handling time and skips it when another file has replaced this upload since.
export const DOCUMENT_RECORDED = 'DocumentRecorded'
export const documentRecordedPayload = z.object({ requirementId: z.string().min(1), uploadId: z.string().min(1) })
export type DocumentRecordedPayload = z.infer<typeof documentRecordedPayload>

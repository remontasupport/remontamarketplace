# Requirements: apply-profile-image (the worker's profile, as a JPEG, goes to n8n on Apply)

Opened 2026-12-13. Record branch `aidlc/apply-profile-image` (from `aidlc/worker-terms` `c229785`).

## Goal

When a worker presses **Apply** on a job in the worker dashboard, an image (JPEG) of the profile the worker sees in the
Apply dialog is created and sent to the n8n webhook with the application. Nothing is downloaded on the worker's device.

## Today (targeted inventory, 2026-12-13)

- **The dashboard Apply** (`apps/app/src/components/dashboard/ApplyModal.tsx`): steps `prompt` -> `profile` (the
  "Full profile resume": `.profile-preview-page` = header with photo, name, services + `WorkerProfileView`
  `isPublicView`, inside a scrolling box) -> `success`. `handleApply` calls `POST /api/worker/jobs/apply` (upserts
  `JobApplication` PENDING; 404 unknown job, 410 inactive), then **from the browser** posts JSON `{ fullName, email,
  mobile, userId, zohoId }` to an n8n webhook whose URL is hard-coded (line 13, `.../webhook/ea912076-...`).
  Fire-and-forget: errors are swallowed, nobody is told.
- **Another apply path, not this one:** `/apply` page -> `POST /api/apply` -> `APPLY_WEBHOOK_URL` (Zoho
  Recruitments). Unchanged by this cycle.
- **The image code exists twice already:** `admin/contractors/[id]/page.tsx` (JPEG of `.profile-card`) and
  `admin/contractors/[id]/profile/page.tsx` (PNG + JPEG), each with `html-to-image` (`^1.11.13`, in the app), style
  overrides and restore, then a download link. The capture of a photo from Blob works there.
- `Job.zohoId` is stored (unique), so the server can find the Zoho id from `jobId`.
- Vercel limits a function's request body to 4.5 MB.

## Decisions (user)

| # | Question | Answer |
|---|---|---|
| D1 | Download the image on the worker's device? | No: only created and sent (2026-12-13) |
| D2 | Which layout? | What the worker sees in the Apply dialog (2026-12-13) |
| D3 | Browser to n8n, or through the app's server? | Through the server, multipart (the proposal accepted with "yes, open the cycle", 2026-12-13) |
| D4 (O1) | How n8n receives the image | A file (multipart), binary `profileImage` (2026-12-13) |
| D5 (O2) | A new webhook URL? | **No: keep the current URL**, moved into `N8N_JOB_APPLY_WEBHOOK_URL` (2026-12-13). It stays readable in old copies of the page's code; noted, not acted on |
| D6 (O3) | Wait for n8n before "Application Sent!"? | No: send in the background (`after()`), failures logged (2026-12-13) |
| D7 | The image must always be made: a server-drawn fallback? | **Browser only** (2026-12-13): a ladder of browser attempts (pixel ratio fitted under the iOS canvas limit, then the photo replaced by initials, then system fonts); if every attempt fails the application goes without an image |
| D8 | Thousands of applications at once | **Move the apply to `apps/api` and its outbox** (2026-12-13): application + outbox event in one transaction; the image straight to the private bucket by ticket; the dispatcher delivers to n8n at a steady pace with retries (2-32 min, then DEAD + alert); a per-worker limit |

## Functional requirements (proposed)

- **R1 Capture.** On Apply, the dialog's profile (`.profile-preview-page`, the whole of it, not only the visible part of
  the scrolling box) becomes a JPEG in the browser. Size is bounded (pixel ratio and quality chosen so a long profile
  stays well under 4 MB); a larger image is refused before upload.
- **R2 One helper.** The capture lives once (`lib/profileImage.ts` or similar: element -> JPEG blob, with the temporary
  style overrides and restore); the two admin exports use it too (download stays theirs). No third copy.
- **R3 Server route.** `POST /api/worker/jobs/apply` takes multipart (`jobId` + `profileImage`) as well as today's JSON.
  It records the application as today, then sends the n8n webhook **from the server**: today's fields, filled from the
  session and the database (name, email, mobile, user id, the job's `zohoId`), plus the JPEG as a file. The webhook URL
  moves to an env variable (`N8N_JOB_APPLY_WEBHOOK_URL`, Production and Preview scopes) and out of the browser code.
- **R4 Failure.** The application is saved whatever happens to the image or n8n (as today). A failed capture still
  applies and sends the webhook without the image; a failed webhook is logged with the job and worker ids (no longer
  silent). The worker sees "Application Sent!" in every case where the application is saved.
- **R5 No download, no new page.** Nothing is saved on the device; the dialog looks as it does today (a short
  "Sending..." state on the button while the image is made).

## Non-functional

- Security: worker-only (session role WORKER), image type checked (`image/jpeg`, magic bytes), size capped; the webhook
  URL is no longer public in the page's code (the current URL should be rotated in n8n afterwards: anyone could post to it).
- No database change, no api (`apps/api`) change: an app-only cycle, rollback = Vercel promote.

## Open questions

None (O1-O3 answered as D4-D6, 2026-12-13).

**Release note (D5):** the same webhook receives multipart instead of JSON from the moment of the merge, so the live
n8n workflow must read the fields from a multipart body (strings) and the file from binary `profileImage` before or at
the merge; the user updates and tests it against the preview first.

## Revision 2026-12-13 (D7, D8): the apply on `apps/api`

The first build (`feat/apply-profile-image` `a196c07`: the Next route sends the webhook in `after()`) is **held, not
merged**: under a spike n8n (one self-hosted server) would refuse or time out uploads and a failure was only logged, so
applications would be lost. It is replaced by:

- **R6 Endpoint.** `POST /v1/worker/jobs/{jobId}/applications` in `worker.contract.ts` (worker-only, CAPTCHA none, a
  per-worker limit, audited): `{ imageUploadId? }`. One transaction: upsert `job_applications` (PENDING; 404 unknown job,
  410 inactive), store the image key, insert outbox `JobApplicationSubmitted { applicationId }`. Answers in
  milliseconds whatever n8n is doing. Withdraw (`PATCH`) stays in the app for now.
- **R7 Image upload.** A ticket for the JPEG (the worker document ticket machinery: signed POST straight to the private
  bucket, `image/jpeg`, at most 4 MB), so the bytes pass through neither Vercel nor the api.
- **R8 Delivery.** Outbox handler `JobApplicationSubmitted`: reads the application, worker and job at send time, fetches
  the image from the bucket and posts multipart to `N8N_JOB_APPLY_WEBHOOK_URL` (Secret Manager, per stage; staging off
  or a test URL) through `postWebhook`; a 4xx is permanent, 5xx/timeouts retry. Pace: the dispatcher's batches (20 per
  2 s poll per instance, 1-4 instances): about 1,000 applications reach n8n in a few minutes instead of at once.
- **R9 Browser ladder (D7).** `captureProfileJpeg` tries: ratio fitted to the iOS canvas area limit; then the photo
  replaced by a placeholder; then fonts skipped. Each failure is logged; none blocks the apply.
- **R10 Proof.** A k6 run of 1,000 concurrent applies against staging (the endpoint's p95, no 5xx except the limit's
  429, every event DONE or retrying, nothing DEAD with n8n up); recorded in the construction notes.
- Additive migration only (a nullable image key on `job_applications`), as n8n reads the production database.

### Open (to the user)

| # | Question | Proposed |
|---|---|---|
| O6 | Keep the application images in the bucket after n8n has them? | 90 days, then a scheduled job deletes them (report mode first, as `document-version-retention`) |
| O7 | Per-worker limit on applies | 30 per hour (a real worker applies to a handful; protects against a script) |

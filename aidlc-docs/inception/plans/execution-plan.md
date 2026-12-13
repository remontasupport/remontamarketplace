# Execution plan: apply-profile-image

App-only (`apps/app`); no `apps/api`, no migration. One unit, one PR; the n8n side is the user's.

## U1 `apply-image` (branch `feat/apply-profile-image`)

1. **Helper (reuse):** `apps/app/src/lib/profileImage.ts`: `captureElementJpeg(element, options) -> Blob`
   (html-to-image `toJpeg`, temporary style overrides with restore in `finally`, full scroll height). The two admin
   exports (`admin/contractors/[id]/page.tsx`, `.../profile/page.tsx`) switch to it, keeping their own download.
2. **Route:** `POST /api/worker/jobs/apply` accepts multipart (`jobId`, `profileImage`) and JSON. After the upsert,
   it builds the webhook body from the session + `authPrisma` (worker name, mobile; the job's `zohoId`) and posts it as
   multipart to `N8N_JOB_APPLY_WEBHOOK_URL` inside `after()`; logs failure. Type and size checks on the image.
3. **Modal:** `handleApply` captures `.profile-preview-page` (a ref), sends multipart; the hard-coded n8n URL and the
   browser-side post are removed. Capture failure -> apply without the image.
4. **Tests:** the route (multipart and JSON, 401/403, bad type, oversize, webhook body fields, webhook failure does not
   fail the apply) with fetch mocked; the helper's restore-on-error.
5. **Docs:** a short section on the Apply webhook in `docs/worker/README.md` (fields, the file, the env variable).

## Order of release

1. The user: `N8N_JOB_APPLY_WEBHOOK_URL` in Vercel Production = the current webhook URL (D5); Preview = a test copy of
   the workflow (or its test URL). The workflow reads a multipart body (fields + binary `profileImage`).
2. PR -> CI -> preview: sign in as a staging worker, Apply on a job, check n8n received the fields and a readable JPEG
   of the profile; apply with the webhook pointing nowhere still shows "Application Sent!".
3. The live workflow switched to multipart; merge (production = the merge); apply once on production and check n8n.

## Reuse

`html-to-image` (already a dependency); the admin capture logic (moved, not copied); the existing apply route and its
auth checks; `after()` from `next/server`.

## Revision 2026-12-13 (D7, D8): two units; the first build held

`feat/apply-profile-image` `a196c07` is held (not merged); its capture helper, admin refactor and tests carry into U2.

### U1 `apply-api` (branch `feat/apply-api`)
1. Migration (additive): `job_applications."profileImageKey" TEXT NULL`.
2. Contract (`worker.contract.ts`): `createApplicationImageTicket` and `applyForJob`; schemas in `packages/schemas`.
3. Handlers + application service: the transaction (upsert, key, outbox event); the ticket reusing the worker document
   ticket code with a JPEG/4 MB spec.
4. Outbox handler `job-apply-webhook.ts` (beside `account-details-webhook.ts`): body built at send time, multipart via
   `postWebhook` (extended for a file if it takes JSON only), the config value `N8N_JOB_APPLY_WEBHOOK_URL` + secret per stage.
5. Tests: unit + database-gated (transaction, idempotent re-apply, 404/410, the handler's body and failure split).
6. k6 script `tests/load/apply.test.js`: 1,000 concurrent applies on staging.
7. Docs: `docs/worker/README.md` (the entries, the event, the webhook).
Release: merge -> staging -> preview checklist + the load run -> promotion of the image.

### U2 `apply-app` (the held branch, reworked)
1. `captureProfileJpeg` ladder (D7).
2. ApplyModal: ticket -> upload to the bucket -> `applyForJob` through `createClient(workerContract)` with the api token;
   the Next `POST /api/worker/jobs/apply` route goes back to JSON only and is no longer called by the dialog (removed
   in the same PR if nothing else calls it).
Release: after U1 is on production. n8n workflow switched to multipart before.

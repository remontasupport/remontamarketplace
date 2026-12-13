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

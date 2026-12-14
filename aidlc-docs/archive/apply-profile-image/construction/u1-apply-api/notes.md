# U1 `apply-api`: construction notes

Branch `feat/apply-api`, commit `2dd8fe4` (from `main` `e618851`), pushed 2026-12-13. PR not yet opened.
The first build (`feat/apply-profile-image` `a196c07`, `construction/u1-apply-image/notes.md`) stays held for U2.

## What changed

- **Contract** (`packages/api-contract`): `job-applications.ts` (`jobParamsSchema`, `applyForJobBodySchema`
  `{imageUploadId?}`, `jobApplicationSchema`, `APPLICATION_IMAGE_MAX_BYTES` 4 MB, `APPLICATIONS_PER_HOUR` 30);
  `applyForJob` POST `/v1/worker/jobs/:jobId/applications`, `workerWrite(JOB_APPLICATION, {limit: 30, window: '1h'})`
  (`workerWrite` takes a `window`). The image ticket is the existing `createServiceDocumentTicket` (image/jpeg): no new
  ticket code. 410 is not in the error envelope: an inactive job is **409**. openapi.json regenerated.
- **Migration** `20261213120000_job_application_image`: `job_applications."profileImageKey" TEXT NULL` + `AuditAction`
  `JOB_APPLICATION` (down.sql drops the column; the enum value stays, as admin-clients'). Expand-only.
- **api** `modules/worker/application/job-applications.ts`: job + profile read first (404/409 before the bucket);
  `stageDocument` with `APPLICATION_IMAGE_RULES` (`StageRules.prefix` added: `applications/`); one `writeTransaction`:
  `SELECT ... FOR UPDATE`, create / WITHDRAWN->PENDING + `enqueue(JobApplicationSubmitted)`, PENDING -> nothing queued;
  P2002 (two first applies) -> once more; audit `JOB_APPLICATION`. The image best-effort (D7). A moved image is deleted
  if nothing records it; an image no row names after a repeat apply is deleted after the commit.
- **Outbox handler** `outbox/job-apply-webhook.ts`: multipart (fields + `profileImage`), `Bulkhead`
  (`JOB_APPLY_WEBHOOK_CONCURRENCY` 4, queue 40, 10 s), 12 s timeout; image gone -> sent without; store failure -> retry.
  `postWebhook` / `SafeHttpClient` take FormData.
- **Job** `application-image-retention` (daily, 90 days, `APPLICATION_IMAGE_RETENTION=report` default).
- **Config/infra**: `N8N_JOB_APPLY_WEBHOOK_URL` (secret, `off` allowed; outbound host), stage table + rendered YAML,
  bootstrap, README, `.env.example`, `scripts/local/run-api.sh`.
- **Load test** `apps/api/scripts/load-apply.ts` (+ pure parts tested): N applies at once over W workers and
  ceil(N/W) throw-away jobs, outbox drain, cleanup; staging guards from `load-worker.ts` (now exports `secret`, `mint`).
- Docs: `docs/worker/README.md` "Applying for a job".

## Gates (local, 2026-12-13)

api quality: 1,267 passed, 287 skipped (database-gated, Docker down here: **CI's API Quality is the proof** of
`job-applications.int.test.ts`, 8 tests); api-contract 148; infra 43 (render:check); db 50; app typecheck 53 known.

## Release order (the user)

1. **Before the merge** (a missing secret stops the staging deploy): Secret Manager
   `remonta-api-staging-N8N_JOB_APPLY_WEBHOOK_URL` = `off` (or a test workflow's URL) and
   `remonta-api-N8N_JOB_APPLY_WEBHOOK_URL` = the current n8n URL (D5) -- `printf '%s' '<value>' | gcloud secrets
   versions add <name> --data-file=-` (create the secret first if bootstrap has not: `gcloud secrets create <name>`).
2. PR -> CI (API Quality runs the database tests) -> merge -> deploy-api to staging (migration on rehearse-w1).
3. Staging: the entry answers (a worker token: 201, re-apply no second event, 409 inactive); the load run
   (`RATE_LIMIT_EXEMPT_IPS` = the runner's IP on staging, then remove) recorded here.
4. n8n: the workflow reads multipart (fields + binary `profileImage`) before the prod promotion (the browser's JSON
   post keeps working until U2 merges; the api posts multipart from the promotion on, only for U2's applies).
5. Promote the image to prod (full sha). U2 merges after.

## Staging (2026-12-13)

- #184 merged (`main` `00293a5`); deploy-api success: `remonta-api-staging-00088-lvf` = image `00293a58ee9b211966b1e67e5c7e8415d4c97e61`.
  Health 200; the migration finished on rehearse-w1 (column present); no token 401; a worker's apply to an unknown job
  404 "This job is no longer available.".
- **Load run 1** (`load-apply.ts`, run `mxlu3csr`; RATE_LIMIT_EXEMPT_IPS set as revision 00089, removed as 00090, env
  checked identical to before): 1,000 applies over 200 workers and 5 jobs, sent in 4.7 s from one machine.
  **117 × 201, 883 × 503 (shed: `request failed shed` 868 in the log), 0 × 429**; accepted median 3.6 s, p95 4.5 s;
  the outbox drained the 117 in 13 s, none DEAD (webhook `off`). Cleanup done.
- Reading: staging is **one instance** (max 1), `MAX_IN_FLIGHT` 64, `DB_POOL_SIZE` 5: about 26 applies/s per
  instance, the rest refused at once with 503 + Retry-After (the designed shedding, no hang, no lost write). Prod has
  up to 10 instances, but adding them takes tens of seconds, so a true same-second burst is shed there too.
  Nothing was lost or half-written; a 503 means "not saved, try again". So the client must retry.
- **Load run 2** (the script retries a 503 after Retry-After + 0-2 s jitter, up to 90 s, as U2's dialog will;
  branch `chore/load-apply-retry`; exemption revision 00091, removed as 00092, env identical, health 200):
  **1,000/1,000 saved**, 0 × 429, 2,143 503s retried on the way, the last saved **24.5 s** after the burst
  (per application median 14.2 s, p95 23.7 s); outbox drained in 99 s, none DEAD. PASS.
  => U2 must retry 503 with Retry-After + jitter for about a minute, keeping "Applying…" on screen.

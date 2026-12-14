# Apply profile image (cycle closed 2026-12-14)

**Goal (user, 2026-12-13):** on the worker dashboard's Apply, a JPEG of the worker's profile goes to the n8n webhook
(nothing downloaded on the device).

## What shipped (live)

| PR | Content |
|---|---|
| #184 `00293a5` (U1 `apply-api`) | `applyForJob` contract entry on `apps/api`; migration `20261213120000_job_application_image`; outbox handler posts multipart to `N8N_JOB_APPLY_WEBHOOK_URL` (bulkhead, paced retries); 30 applies/h per worker (D10); 90-day image retention job (D9, report mode); `scripts/load-apply.ts` (run 2: 1,000/1,000 PASS). Production api `00293a5` (`remonta-api-00036-hjn`) |
| #185 `8681850` (U2 `apply-app`) | the Apply dialog captures the profile JPEG in the browser (three tries, D7), stages it by the document ticket and calls `applyForJob`, retrying 503 by Retry-After + jitter. Verified in production by the user |
| #186 `36347a7` | Apply image: experience flat (no dropdown, no box); the api names the n8n file after the worker (`imageFileNameOf`, needs an api promotion of `36347a7` or later: follow-up 55) |
| #187 `d11159d` | My Profile lists its 18 pages directly (no sub-groups) |
| #188-#193 (`4715fd4`..`5d331fc`) | Apply image as a one-page resume: desktop layout on phones, every unique service, 1200 px wide, A4-shaped columns, long words wrap, "Cultural background" and "Religion" on their own lines |

## Decisions

D1 no download; D2 the layout the worker sees (later a resume page, #190-#193); D3/D8 through `apps/api` + outbox;
D4 multipart file; D5 keep the existing n8n URL (now a secret); D6 background send; D7 browser-only image, no server
fallback; D9 90-day retention; D10 30 applies/h. The first build `feat/apply-profile-image` `a196c07` was held and
never merged (superseded by U1/U2).

## Records

`inception/` (requirements, plan), `construction/<unit>/notes.md` (release order, checks), `aidlc-state-at-close.md`.

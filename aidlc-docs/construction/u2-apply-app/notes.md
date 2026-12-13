# U2 `apply-app`: construction notes

Branch `feat/apply-app` (from `main` `00293a5`): `c892577` (the load script's retry, cherry-picked from
`chore/load-apply-retry`) + `0babcf0`, pushed 2026-12-13. PR not yet opened. Replaces the held `feat/apply-profile-image`
(`a196c07`): its capture helper and admin refactor carried over; its Next multipart route and browser n8n post dropped.

- `lib/profileImage.ts`: `captureProfileJpeg` ladder (`APPLY_IMAGE_ATTEMPTS`): ratio 2 q.9, ratio 1 q.8, ratio 1 q.7
  without IMG and web fonts; every try `imagePlaceholder` (grey pixel) and the ratio fitted to 16,777,216 canvas px.
- `features/worker/apply.ts`: image -> `stageDocument` (ticket retried while busy, 20 s) -> `applyForJob` (retried while
  busy, 75 s total); refusals never retried; messages `APPLY_MESSAGES`. `ApiOutcome.unavailable` carries `retryAfterSeconds`.
- `ApplyModal.tsx`: ref on `.profile-preview-page`; no session, no n8n URL, no `jobZohoId` (NewsSlider too).
- Next route `/api/worker/jobs/apply`: POST removed, PATCH (withdraw) kept.
- Gates: app quality OK (53 type / 273 lint known, 822 tests); app build OK.

## Release order (strict)

1. n8n workflow reads multipart (fields + binary `profileImage`) -- the api posts multipart for every U2 apply.
2. Promote the api to prod (`00293a58ee9b211966b1e67e5c7e8415d4c97e61`) **before** U2 merges: without the endpoint every
   production Apply would answer 404 ("This job is no longer available.").
3. U2 PR -> CI -> preview (staging api): apply to a staging job; check the row's `profileImageKey`, the object under
   `applications/`, the outbox event DONE (webhook off on staging) -> merge -> production check: one real apply, its
   n8n execution shows the fields and the image.

# U1 `apply-image`: construction notes

Branch `feat/apply-profile-image`, commit `a196c07` (from `main` `e618851`), pushed 2026-12-13. PR not yet opened.

## What changed (apps/app only)

- `src/lib/profileImage.ts`: `captureElementImage` (html-to-image; width, class, hidden parts and inline styles set for
  the capture and restored in `finally`), `downloadDataUrl`, `profileFileName`, `dataUrlToBlob` (decoded locally, not a
  fetch of a data: URL), `captureProfileJpeg` (pixel ratio 2 / q 0.9, then 1 / 0.8; null if over 4 MB or on error),
  `MAX_PROFILE_IMAGE_BYTES` (4 MB).
- The admin downloads (`admin/contractors/[id]/page.tsx` card JPEG; `.../profile/page.tsx` PDF and JPEG) use the helper;
  their own style/restore copies are gone. Behaviour kept (widths, classes, hidden parts, file names; a missing first
  name now gives `_Profile` instead of `undefined...`).
- `ApplyModal.tsx`: a ref on `.profile-preview-page`; Apply posts multipart `jobId` + `profileImage`; the hard-coded n8n
  URL, the browser post, `useSession` and the `jobZohoId` prop (and its passing in `NewsSlider.tsx`) are removed.
- `POST /api/worker/jobs/apply`: multipart or JSON. Multipart: after the upsert, `after()` posts multipart `fullName`,
  `email`, `mobile`, `userId`, `zohoId` (+ `profileImage` if a JPEG by type and FF D8 FF signature, at most 4 MB) to
  `N8N_JOB_APPLY_WEBHOOK_URL`; unset URL or a non-2xx is logged. JSON (a page loaded before the release, which posts
  the webhook itself): no webhook, so no duplicate during the switch-over.
- `docs/worker/README.md` §10.

## Gates (local, 2026-12-13)

- `@remonta/app quality`: typescript 53 known; eslint 273 known (one signature improved, baseline tightened);
  817 tests passed (13 new: route 9, helper 4).
- `turbo run build --filter=@remonta/app`: success. The build regenerated the Prisma clients (stale in git, follow-up 6):
  restored, not committed.
- Not checked locally: the image in a real browser (node test environment). The preview checklist covers it.

## Before the merge (the user)

1. Vercel `N8N_JOB_APPLY_WEBHOOK_URL`: Production = the current webhook URL (D5); Preview = a test workflow/URL.
2. The n8n workflow reads the multipart body: the fields as before, the file as binary `profileImage`.
3. Preview: Apply as a staging worker; n8n gets the fields and a readable JPEG of the profile as shown in the dialog.

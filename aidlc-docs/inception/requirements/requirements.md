# Requirements: share-profile-resume (the shared profile link looks like the Apply image)

Opened 2026-12-16. Record branch `aidlc/share-profile-resume` (from `aidlc/document-expiry` `eff56f2`).

## Goal

The page opened from a **Share Profile** link has the same layout as the resume image sent when a worker applies.

## Today (targeted inventory, `main` `5d331fc`)

- **The link**: admin worker profile page (`apps/app/src/app/admin/contractors/[id]/profile/page.tsx`) ->
  `POST /api/share/generate` (admin only, 30 days) -> `/share/profile/<token>`.
- **The page** (`app/share/profile/[token]/page.tsx`): reads `GET /api/share/profile?token=`, prints its own header and
  `WorkerProfileView` with `isPublicView`. Experience areas open and close; unique services sit behind "Show more".
- **The Apply image**: `components/profile/ProfileResume.tsx` + `profile-resume.css`, filled by `resumeContent`
  (`features/worker/resume.ts`, tested). A fixed 1240 px page, because it was only ever drawn for an image.
- **The data fits**: `fetchProfileByUserId` returns the fields `resumeContent` reads, except that `additionalInfo` is
  null for a worker without that row, and some of its types are stale (`hasVehicle` boolean, `uniqueService` string; the
  columns are text and text[]).
- **The api route returns more than the page prints**: the full last name and the creation date reach the browser.

## Functional requirements (proposed)

- **R1 Same layout.** The shared page renders `ProfileResume` with `resumeContent`: one component for both, no copy.
- **R2 Computer.** At full width it matches the Apply image. Narrower windows shrink or stack without sideways scrolling.
- **R3 Phones.** O1.
- **R4 The Apply image does not change**: the screen rules apply to the shared page only, never to the capture.
- **R5 Only what is printed leaves the server**: `GET /api/share/profile` returns the resume content, so the full last
  name no longer reaches the browser. A worker with no additional info still gets a page.

Unchanged: the button, the token, the 30 days, existing links (they show the new layout), the loading and invalid-link
screens, the admin page and its PDF/JPEG downloads, the worker's own preview.

## Open

- **O1 Phones**: stack into one column at a readable size (recommended), or the exact page scaled down to fit.

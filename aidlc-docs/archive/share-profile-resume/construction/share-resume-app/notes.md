# share-resume-app: built 2026-12-16

`feat/share-profile-resume` `9b68a8b9` from `main` `5d331fc`; committed locally, not pushed.

- The shared page prints `ProfileResume`; `/api/share/profile` returns `resumeContent`. The screen rules sit under
  `.resume-screen`, so the Apply capture is untouched: stacked under 1100 px, smaller type under 640 px.
- `fetchProfileByUserId` reads only what the resume prints (no creation date, qualifications or work preferences).
  A worker without an additional-info row gets a page.
- Checks: app quality gate passed (834 tests, 8 skipped); app build passed; rendered with sample data at 1280, 1110,
  about 760 and 380 px, no sideways scrolling. Not yet run against a real profile, a real photo or the Poppins font.

Preview: sign in as admin, Share Profile, open the link on a computer and a phone; an invalid link; one Apply image.

# Plan: share-profile-resume

One unit, `share-resume-app`, branch `feat/share-profile-resume` from `main`. `apps/app` only: no api, database or
environment change. Rollback = Vercel promote.

1. `lib/profileData.ts`: correct the stale types; `app/api/share/profile/route.ts` returns `resumeContent(...)`.
2. `app/share/profile/[token]/page.tsx`: `ProfileResume` in place of the header and `WorkerProfileView`.
3. `profile-resume.css`: screen rules under a wrapper class used only by the shared page.
4. Tests: a worker with no additional info; the response carries no full last name.

Reused: `ProfileResume`, `resumeContent`, `fetchProfileByUserId`, `verifyShareToken`. Nothing new is shared.

Checks: app quality gate, turbo build; on the preview a generated link on a computer and a phone, an invalid link, and
one Apply image compared with before.

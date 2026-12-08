# Requirements: worker-terms (platform Terms of Use for workers)

Cycle opened 2026-12-08. **Draft, not approved**: O1-O4 below are open. Brownfield; the area is the worker sign-up
(`workerRegistration.ts`, `POST /v1/registrations/worker`), the worker dashboard (`/dashboard/worker`, the sidebar
`features/navigation/workerMenu.ts`, the Account page) and the marketing site's legal pages (`apps/web/src/app/policy`).

## Goal

Workers accept Remonta's platform Terms of Use (how the platform works, conduct, privacy, payments), separate from the
Contractor Agreement they already sign at sign-up. The acceptance is recorded (who, which version, when) so it can be
shown later; a new version asks every worker to accept again.

## Today (targeted inventory, 2026-12-08)

- **No Terms of Use exist anywhere.** The marketing site has a Privacy Policy only (`apps/web/src/app/policy/page.tsx`,
  footer link "Policy"). The app has no terms page and no terms column or table.
- **The sign-up's consent** is the pattern to follow: field `consentProfileShare` (kind `consent`, `z.literal(true)`)
  plus the constant `consentWordingVersion` (`CONSENT_WORDING_VERSION = 'worker-profile-share-v1'` in
  `packages/schemas/.../workerRegistrationSchema.ts`), stored by `registerWorker` as
  `worker_profiles.consentProfileShareAt` / `consentWordingVersion`. One time and one version: no history.
- **The Contractor Agreement** (signup-abn-agreement) is a signed PDF at sign-up and on the dashboard; it stays as is.
- **The dashboard tour** (onboarding-tour U1) is the pattern for "has the worker done X": its own read
  `GET /v1/worker/tour` (never cached, apart from the strict profile read), its own write `PUT /v1/worker/tour/seen`
  (api clock, refused while an admin impersonates), shown once by `features/onboarding-tour`.
- **Follow-up 49** (U3 `agreement-required`: `abn` and `agreementUploadId` still optional in the registration schema) is
  the same kind of change this cycle's last unit makes; they can share that PR.

## Functional requirements (proposed)

- **R1 One text, one version.** The Terms of Use text and its version id (`worker-terms-YYYY-MM-DD`) are declared once
  (`packages/schemas/src/data/workerTerms.ts`, as `experienceAreas.ts`). The public page, the sign-up and the dashboard
  read that one copy. A test pins the text's hash to the version: changing the words without a new version fails.
- **R2 Public page.** `remontaservices.com.au/terms` on the marketing site, styled as `/policy`, linked from the footer
  next to Policy (O3).
- **R3 Sign-up.** A required tick box on the photo + consent step: "I have read and agree to the Remonta Terms of Use"
  with a link opening the terms (new tab). Submit sends `termsAccepted: true` and the constant `termsVersion`; the api
  records the acceptance in the same transaction as the account. No account without it (after U3).
- **R4 Record.** Every acceptance is a row: worker, version, time (api clock), source (`SIGNUP` | `DASHBOARD`). History
  is kept; accepting the same version twice changes nothing.
- **R5 Existing workers and new versions.** On the dashboard, a worker whose latest accepted version is not the current
  one sees a Terms of Use dialog: the text, **Accept**, and **Sign out** (O2). Shown before the tour; not shown while an
  admin impersonates the worker (the admin cannot accept for them; the api refuses it too).
- **R6 Dashboard page.** Account -> "Terms of Use": the current text and "You accepted version X on <date>".
- **R7 Admin.** The worker's admin profile shows the accepted version and date (O4).

## Non-functional

- Security Baseline: the accept write is worker-only, refused under impersonation, rate-limited as the other worker
  writes, audited by the pipeline. No new public endpoint (the registration entry gains two fields).
- Additive migration only (n8n reads the production database: nothing renamed or dropped).
- The deployed app parses `GET /v1/worker/profile` strictly: the terms get their own read (as the tour, the rates).

## Open questions (to the user)

| # | Question | Proposed |
|---|---|---|
| O1 | Who provides the Terms of Use text, and is it ready? | The user (reviewed by whoever handles legal); the build can start with a placeholder, never released with it |
| O2 | Existing workers: a dialog that must be accepted, or a reminder they can close? | Must accept (Accept / Sign out) |
| O3 | Public page on the marketing site (`/terms`) as well as in the app? | Yes |
| O4 | Admin sees the accepted version and date on the worker's profile? | Yes |

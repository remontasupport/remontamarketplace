# Requirements: worker-terms (workers accept the platform Terms & Conditions)

Cycle opened 2026-12-08, cancelled the same day and **reopened 2026-12-08** to resume on 2026-12-09 ("I WANT to tackle
this by tomorrow"). **Draft, not approved**: O2, O4, O5 below are open. Brownfield; the area is the worker sign-up
(`workerRegistration.ts`, `POST /v1/registrations/worker`) and the worker dashboard (`/dashboard/worker`, the sidebar
`features/navigation/workerMenu.ts`, the Account page).

## Goal

Workers accept Remonta's platform Terms & Conditions, separate from the Platform Provider Agreement they already sign at
sign-up (whose clause 15 says the provider accepts the Company's terms and conditions, and 15.3 that the Company will
notify providers of updates). The acceptance is recorded (who, which version, when); a new version asks every worker to
accept again.

## Done outside the cycle (2026-12-08): the published texts, on the marketing site

Branch `feat/web-terms-page` (`3ed7e54`), apps/web only:
- **`/terms`**: the Terms & Conditions, **effective 28 September 2026** (user), written to match the Remonta Platform
  Provider Agreement v3 (company, NDIS status, provider rules, NSW law). 17 sections.
- **`/code-of-conduct`**: the Remonta Code of Conduct as supplied (incorporates the NDIS Code of Conduct; its
  Acknowledgment says every worker must acknowledge it as a condition of engagement).
- `/policy` moved onto the shared `components/legal/LegalPage.tsx`; Contact Us removed from the three pages; footer
  bottom bar: Terms & Conditions, Policy, Code of Conduct.
- Open on that PR: the Terms' added sections (accounts, clients, acceptable use, IP, liability) need a legal read;
  `/policy` says Remonta "does not directly provide disability support services" although it is a registered NDIS
  provider.

## Today (targeted inventory, 2026-12-08)

- **No acceptance is recorded anywhere**: no terms column or table.
- **The sign-up's consent** is the pattern: field `consentProfileShare` (kind `consent`, `z.literal(true)`) plus the
  constant `consentWordingVersion` (`CONSENT_WORDING_VERSION` in `packages/schemas/.../workerRegistrationSchema.ts`),
  stored by `registerWorker` as `worker_profiles.consentProfileShareAt` / `consentWordingVersion`. One time, no history.
- **The dashboard tour** (onboarding-tour U1) is the pattern for "has the worker done X": its own read
  `GET /v1/worker/tour` (never cached, apart from the strict profile read), its own write `PUT /v1/worker/tour/seen`
  (api clock, refused while an admin impersonates), shown once by `features/onboarding-tour`.
- **Follow-up 49** (U3 `agreement-required`: `abn` and `agreementUploadId` still optional in the registration schema) is
  the same kind of change this cycle's last unit makes; they can share that PR.

## Decisions (user)

| # | Question | Answer |
|---|---|---|
| D1 | Platform terms of use or the Contractor Agreement? | Platform terms of use (2026-12-08) |
| D2 | Where the text lives | On the website, `/terms` (2026-12-08: "instead of editing the web application, I want to create it on the website") |
| D3 | Effective date of the current Terms | 28 September 2026 |
| D4 | Who writes the text | Built from the Platform Provider Agreement v3; the Code of Conduct as supplied |

## Functional requirements (proposed)

- **R1 Version.** One constant `WORKER_TERMS_VERSION` (`terms-2026-09-28`, the effective date) in `packages/schemas`,
  beside `CONSENT_WORDING_VERSION`. The app does not hold the text: it links to `remontaservices.com.au/terms`. A new
  effective date on `/terms` means a new version here, in the same release.
- **R2 Sign-up.** A required tick box on the photo + consent step: "I have read and agree to the Remonta Terms &
  Conditions" with a link to `/terms` (new tab). Submit sends `termsAccepted: true` and `termsVersion`; the api records
  the acceptance in the same transaction as the account. No account without it (after U3).
- **R3 Record.** Every acceptance is a row: worker, version, time (api clock), source (`SIGNUP` | `DASHBOARD`). History
  is kept; accepting the same version twice changes nothing.
- **R4 Existing workers and new versions.** On the dashboard, a worker whose latest accepted version is not the current
  one sees a Terms & Conditions dialog: a link to read them, **Accept**, and **Sign out** (O2). Shown before the tour; not
  shown while an admin impersonates the worker (the api refuses the write too).
- **R5 Dashboard.** Account -> "Terms & Conditions": the link and "You accepted the terms effective <date> on <date>".
- **R6 Admin.** The worker's admin profile shows the accepted version and date (O4).

## Non-functional

- Security Baseline: the accept write is worker-only, refused under impersonation, rate-limited as the other worker
  writes, audited by the pipeline. No new public endpoint (the registration entry gains two fields).
- Additive migration only (n8n reads the production database: nothing renamed or dropped).
- The deployed app parses `GET /v1/worker/profile` strictly: the terms get their own read (as the tour, the rates).

## Open questions (to the user, 2026-12-09)

| # | Question | Proposed |
|---|---|---|
| O2 | Existing workers: a dialog that must be accepted, or a reminder they can close? | Must accept (Accept / Sign out) |
| O4 | Admin sees the accepted version and date on the worker's profile? | Yes |
| O5 | The Code of Conduct says every worker must acknowledge it: the same tick box and dialog ("Terms & Conditions and Code of Conduct"), or a separate one? | One tick box, one row per document (`document` = `terms` / `code-of-conduct`) so either can change alone |

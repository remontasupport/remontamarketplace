# Execution plan: worker-terms (draft)

Draft 2026-12-08, revised the same day after D2 (the text lives on the website). Waits on O2, O4, O5. Extensions as the
last cycles: Security Baseline (blocking), Resiliency Baseline, PBT where a rule is shared by contract and form.

**Prerequisite:** `feat/web-terms-page` merged and live (`/terms`, `/code-of-conduct`), since the app links to them.

## Reuse (no second copy)

| Need | Existing piece |
|---|---|
| Version declared once | a constant as `CONSENT_WORDING_VERSION` (`packages/schemas`) |
| The text | the website's `/terms` and `/code-of-conduct` (apps/web); the app only links |
| Sign-up tick box | field kind `consent` (form engine, `fields.tsx`); the version as a definition `constant` (as `consentWordingVersion`) |
| Own read + write, never cached, refused under impersonation | the tour's entries `getTour` / `putTourSeen` (`workerRead({ noCache: true })`, `workerWrite(...)`) |
| Write in the sign-up transaction | `registerWorker` (as the consent and agreement rows) |
| Admin read of one worker's section | the admin entries as `getWorkerRates` (`/v1/admin/workers/:workerId/...`) |
| Dialog | `components/ui/dialog.tsx`; mounted beside the tour in the worker dashboard layout |
| Required-later step | follow-up 49's PR (`agreement-required`) |

New: one table, three contract entries, one dialog, one Account page section.

## Units

### U1 `terms-api` (packages/schemas, packages/db, packages/api-contract, apps/api) -- one PR, staging, preview checklist, promote

- **Version**: `WORKER_TERMS_VERSION = 'terms-2026-09-28'` (and `CODE_OF_CONDUCT_VERSION` if O5 = separate rows).
- **Migration** `202612xx120000_worker_terms_acceptances`: table `worker_terms_acceptances` (`id`, `workerProfileId`
  FK cascade, `document` (O5), `version`, `acceptedAt`, `source` `SIGNUP`|`DASHBOARD`, unique (`workerProfileId`,
  `document`, `version`)). Additive.
- **Contract**: `getTerms` `GET /v1/worker/terms` -> `{ currentVersion, accepted: { version, acceptedAt } | null }`
  (never cached); `acceptTerms` `PUT /v1/worker/terms/accept` body `{ version }`: must equal the current version
  (else 409 `terms-version-changed`, the dialog reloads), insert or nothing, refused under impersonation; admin
  `getWorkerTerms` `GET /v1/admin/workers/:workerId/terms`. Registration body gains `termsAccepted` (literal true) and
  `termsVersion` (literal current), **optional while the old app is live** (as U1 of signup-abn-agreement).
- **registerWorker**: with them, a `SIGNUP` row in the transaction; without, unchanged.
- **Tests**: unit + database (accept twice = one row; stale version 409; impersonation refused; sign-up with and
  without; admin read), contract checks. **Docs**: `docs/signup/`, `docs/worker/README.md`, `docs/admin/README.md`.

### U2 `terms-app` (apps/app) -- one PR, after U1 is promoted

- Sign-up: the tick box + link to `/terms` (and `/code-of-conduct`, O5) on the photo + consent step, required on the
  form (as the `agreement` kind is while the contract keeps it optional); `termsVersion` as a constant.
- Dashboard: `TermsGate` dialog (link, Accept, Sign out) when `accepted?.version !== currentVersion`; the tour waits
  for it; hidden under impersonation.
- Account -> "Terms & Conditions" section (link + accepted version and date).
- Admin worker profile: "Terms accepted: <version>, <date>" or "Not accepted" (O4).
- **Tests**: form accepts = contract accepts; the gate's show/hide rule (accepted, stale, none, impersonating).

### U3 `terms-required` (packages/schemas) -- small PR after U2 is live, together with follow-up 49

- `termsAccepted` / `termsVersion` required in the registration schema; with them `abn` and `agreementUploadId`
  (follow-up 49) and `services` at most 1. Staging, promote.

## Order and risk

`feat/web-terms-page` live -> U1 merge -> staging -> preview checklist (the CLAUDE.md list + a sign-up without terms
still works = old app; accept via the api) -> promote -> U2 merge (preview: sign-up with terms; an existing staging
worker sees the dialog, accepts, it does not return; Account page; admin view) -> production check -> U3.

On U2's release **every existing worker** sees the dialog on their next dashboard visit (intended: R4).
Changing the Terms later = a new effective date on `/terms` **and** a new `WORKER_TERMS_VERSION` in the same release;
the dialog then asks everyone again (agreement clause 15.3: the Company notifies providers of updates).

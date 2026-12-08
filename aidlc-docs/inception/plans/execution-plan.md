# Execution plan: worker-terms (draft)

Draft 2026-12-08, waits on the requirements' O1-O4. Extensions as the last cycles: Security Baseline (blocking),
Resiliency Baseline, PBT where a rule is shared by contract and form.

## Reuse (no second copy)

| Need | Existing piece |
|---|---|
| Text + version declared once | a data file in `packages/schemas/src/data/` (as `experienceAreas.ts`); the version constant as `CONSENT_WORDING_VERSION` |
| Sign-up tick box | field kind `consent` (form engine, `fields.tsx`); the version as a definition `constant` (as `consentWordingVersion`) |
| Own read + write, never cached, refused under impersonation | the tour's entries `getTour` / `putTourSeen` (`workerRead({ noCache: true })`, `workerWrite(...)`) |
| Write in the sign-up transaction | `registerWorker` (as the consent and agreement rows) |
| Admin read of one worker's section | the admin entries as `getWorkerRates` (`/v1/admin/workers/:workerId/...`) |
| Dialog | `components/ui/dialog.tsx`; mounted beside the tour in the worker dashboard layout |
| Public page | `apps/web/src/app/policy/page.tsx` and `styles/policy.css`; footer `Footer.tsx` |
| Required-later step | follow-up 49's PR (`agreement-required`) |

New: one table, three contract entries, one dialog, one Account page section, one marketing page.

## Units

### U1 `terms-api` (packages/schemas, packages/db, packages/api-contract, apps/api) -- one PR, staging, preview checklist, promote

- **Data**: `workerTerms.ts` (`WORKER_TERMS_VERSION`, title, sections); a test pins the text hash to the version.
- **Migration** `2026120812xxxx_worker_terms_acceptances`: table `worker_terms_acceptances` (`id`, `workerProfileId`
  FK cascade, `version`, `acceptedAt`, `source` `SIGNUP`|`DASHBOARD`, unique (`workerProfileId`, `version`)). Additive.
- **Contract**: `getTerms` `GET /v1/worker/terms` -> `{ currentVersion, accepted: { version, acceptedAt } | null }`
  (never cached); `acceptTerms` `PUT /v1/worker/terms/accept` body `{ version }`: must equal the current version
  (else 409 `terms-version-changed`, the dialog reloads), insert or nothing, refused under impersonation; admin
  `getWorkerTerms` `GET /v1/admin/workers/:workerId/terms`. Registration body gains `termsAccepted` (literal true) and
  `termsVersion` (literal current), **optional while the old app is live** (as U1 of signup-abn-agreement).
- **registerWorker**: with them, a `SIGNUP` row in the transaction; without, unchanged.
- **Tests**: unit + database (accept twice = one row; stale version 409; impersonation refused; sign-up with and
  without; admin read), contract checks. **Docs**: `docs/signup/`, `docs/worker/README.md`, `docs/admin/README.md`.

### U2 `terms-app` (apps/app, apps/web) -- one PR, after U1 is promoted

- Sign-up: the tick box + link on the photo + consent step, required on the form (as the `agreement` kind is while the
  contract keeps it optional); `termsVersion` as a constant.
- Dashboard: `TermsGate` dialog (text, Accept, Sign out) when `accepted?.version !== currentVersion`; the tour waits
  for it; hidden under impersonation.
- Account -> "Terms of Use" section (text + accepted version and date).
- Admin worker profile: "Terms accepted: <version>, <date>" or "Not accepted".
- apps/web: `/terms` page + footer link (reads the same data file; P-1 holds: `@remonta/schemas` only).
- **Tests**: form accepts = contract accepts; the gate's show/hide rule (accepted, stale, none, impersonating).

### U3 `terms-required` (packages/schemas) -- small PR after U2 is live, together with follow-up 49

- `termsAccepted` / `termsVersion` required in the registration schema; with them `abn` and `agreementUploadId`
  (follow-up 49) and `services` at most 1. Staging, promote.

## Order and risk

U1 merge -> staging -> preview checklist (the CLAUDE.md list + a sign-up without terms still works = old app; accept on
the dashboard via the api) -> promote -> U2 merge (preview: sign-up with terms; an existing staging worker sees the
dialog, accepts, it does not return; Account page; admin view; `/terms` on the web preview) -> production check -> U3.

On U2's release **every existing worker** sees the dialog on their next dashboard visit (intended: R5).
Release only with the final text (O1); the version id changes with every text change.

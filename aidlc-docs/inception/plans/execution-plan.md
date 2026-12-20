# Plan: client-intake

Three units, each its own PR from `main`, in this order. The order is forced: the app form must not reach production
before the api answers it there, and the buttons must not appear before the form works live.

## U1 `intake-api` (branch `feat/intake-api`) -- the api path: proven on a Preview, then promoted

1. `packages/schemas`: `clientIntakeSchema` (strict object, + `captchaToken`); the enums `IntakeSubmitter`
   (`SELF | FAMILY | COORDINATOR`) and `IntakeStart` (`ASAP | WITHIN_MONTH | EXPLORING`); funding reuses `FundingType`.
2. `packages/db`: migration `<date>120000_client_intakes` (the two enums, `client_intakes`, FK `localityId` ->
   `au_localities`, index on `createdAt`, `AuditAction` + `CLIENT_INTAKE_RECEIVED`); `down.sql` drops the table and
   types (the enum value stays).
3. `packages/api-contract`: `intake.contract.ts` (area `intake`, entry `submitClientIntake`), listed in `index.ts`;
   a `public-endpoints.json` line; `openapi.json` regenerated.
4. `apps/api`: `modules/intake/` (handlers, `application/submit-intake.ts` = row + audit + enqueue in `unitOfWork`,
   `domain/events.ts`); the notification handler and `templates.ts` entries (team email; O2 confirmation);
   config `INTAKE_NOTIFY_TO` (email, required), `.env.example`, `infra/lib/stages.ts` per stage + `render`.
5. Tests: contract checks; the handler (202, row, audit, one outbox event with the id only); the email handler (every
   answer escaped, reply-to, idempotency key); the database tests in CI.
6. `docs/intake/README.md`.

Merge -> staging. Preview checklist: health 200; a submission from the U2 PR's preview (CAPTCHA rules out `curl`)
lands a row, an outbox `DONE`, the email at the staging address. Then promote the same sha to prod.

## U2 `intake-app` (branch `feat/intake-app`) -- after U1 runs on prod

1. `packages/form-engine/src/kinds.ts`: kinds `choice` (single option, value from a fixed list) and `longText`
   (max length from the contract).
2. `components/ui/form-wizard/fields.tsx`: `ChoiceField` (option cards, as the sign-up's "who is completing" cards),
   `LongTextField` (textarea + counter); `FormWizard` `FieldSlot`: two cases.
3. `features/forms/definitions/clientIntake.ts` + `ClientIntakeWizard.tsx`; `app/get-started/page.tsx` (same backend
   resolution and "unavailable" screen as the worker sign-up), `layout.tsx` (the simple header), `thank-you/page.tsx`.
4. O4 if yes: on success the engine keeps the named answers in `sessionStorage` for one hand-off, and
   `/registration/clients` reads them once.
5. Tests: the definition matches the contract; the two kinds' rules; "what the form accepts, the contract accepts".

Preview: submit as each of the three submitters; the email arrives (staging address); thank-you; the button.

## U3 `intake-links` (branch `feat/intake-links`) -- apps/web, after U2 is live

The six call-to-action targets in R7 -> `https://app.remontaservices.com.au/get-started`. Preview: each button.

## Reused, nothing copied

The CAPTCHA pipeline, rate limits, audit, outbox and mailer; `locality`, `services`, `consent` kinds and their
adapters; `resolveBackend` and `SignupUnavailable`; `FundingType`. New shared pieces: two field kinds (any form).

## Rollback

U3/U2: Vercel promote. U1: the previous api image; the table is expand-only and stays.

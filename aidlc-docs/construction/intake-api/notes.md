# U1 intake-api: construction notes

Branch `feat/intake-api` `eb2559a` (from `main` `3822df1`), pushed 2026-12-20. 30 files.

## Built

- `POST /v1/intakes/client` (`intake.contract.ts`, area `intake`): public, reCAPTCHA `client_intake`, 5/h IP, 300/h global,
  8 KB, audit `CLIENT_INTAKE_RECEIVED`; `public-endpoints.json`; `openapi.json` regenerated.
- `clientIntakeSchema` (+ labels) in `packages/schemas`; the sign-up's `personName`, `auMobileSchema`, `catalogueIdSchema`,
  `captchaTokenSchema` exported for reuse. Cross-field rule (participant's name unless SELF) by `superRefine` on both the
  form and request schemas (zod 4 cannot extend a refined object).
- `client_intakes` + enums `IntakeSubmitter`, `IntakeStartTiming`; migration `20261220120000_client_intakes` (generated
  with `migrate diff` from main's schema; header and `down.sql` in the house style).
- `modules/intake/` (handler, `submit-intake.ts`: services and suburb checked, one transaction with audit and outbox);
  `notifications/intake-emails.ts` (team email reply-to the person, receipt with the sign-up link; idempotency keys
  `intake-team/<event>`, `intake-confirmation/<event>`).
- Config `INTAKE_NOTIFY_TO` (default clientcare@), `INTAKE_SUBJECT_PREFIX` (staging `[STAGING]`, prod empty); stages.ts,
  rendered yaml, the stage-difference test.
- Shared changes: `Email.replyTo` (Resend `reply_to`), `resolveServices(..., fields)`, `layout(..., footer)`.
- `docs/intake/README.md`.

## Gates (local, 2026-12-20)

api 1,290 passed (32 database suites skipped: Docker down; `intake.int.test.ts` runs in CI) · api-contract 150 · schemas
108 · form-engine 82 · infra 43 + render:check · db 50 · app quality OK (after a local `db:generate`: the local app
client predated `shareCode`; regenerated clients discarded, not committed).

## Open

- `down.sql` not run against a Neon branch yet (migrations README asks for it).
- Preview checklist needs U2 (CAPTCHA rules out curl); then the prod promotion of this sha's image.

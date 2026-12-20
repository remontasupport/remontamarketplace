# Client intake — documentation

A person looking for support, or someone acting for them (a family member or carer, or a support coordinator), leaves
basic details **without an account**. The request is saved, the client care team is emailed, and the person gets a short
receipt. It takes over the Zoho "Referral & Service Request Form" (whose pages, web `/registration/user` and app
`/registration/client`, are kept unchanged). Written from the code on 2026-12-20 (client-intake U1); the code wins, and
this file is fixed in the same PR as any change.

## Flow

1. The form (client-intake U2: a form-engine definition on app `/get-started`, shown in a modal on the marketing site,
   U3) sends `POST /v1/intakes/client` with a reCAPTCHA v3 token for the action `client_intake`.
2. The api checks the token and the limits, then the suburb (current `au_localities` row) and the services (catalogue
   categories; subcategories must belong to a chosen category).
3. One transaction: the `client_intakes` row, an `audit_logs` row (`CLIENT_INTAKE_RECEIVED`, metadata `intakeId`,
   `submittedBy`), and the outbox event `ClientIntakeReceived { intakeId }`. Answer: `202 accepted`.
4. The outbox handler (`notifications/intake-emails.ts`) reads the row and sends two emails:
   - to `INTAKE_NOTIFY_TO` (client care), every answer in words, **reply-to the person**;
   - to the person, "we've received your request" with a link to the client sign-up.
   Each is idempotent on the event id; the outbox retries failures (6 attempts) and marks a deleted intake DEAD.

## The page (client-intake U2)

- **App `/get-started`**: the form-engine definition `clientIntake.ts` in four steps (who it is for · contact details ·
  suburb, services, funding, start · note and consent). The rules are the contract's; the option words are the schema's.
  Without `NEXT_PUBLIC_API_URL` or the reCAPTCHA key it shows "temporarily unavailable", like the worker sign-up.
- **Who it is for** decides what is asked: the organisation only for a support coordinator, the participant's name only
  when the person fills it in for someone else (`showWhen`). A hidden field is neither checked nor sent.
- **`?embed=1`**: the marketing site's modal (U3) frames the page. No header, and the thank-you page stays embedded.
  The page posts `{type:'remonta-intake:height', height}` whenever its height changes, `{type:'remonta-intake:close'}`
  when Escape is pressed inside it, and, on the thank-you page, `{type:'remonta-intake:done'}`. In a frame it measures
  the body and turns off `min-h-screen`, so the modal can shrink as well as grow. The messages carry no personal data; the modal must check that `event.origin` is the
  app's origin. "Create your account" opens in the top window.
- **Who may frame it**: `Content-Security-Policy: frame-ancestors` on `/get-started*` (`apps/app/src/config/intakeFrame.ts`):
  in production the app and the marketing site only; on previews and locally also `https://*.vercel.app` and localhost.
- **The modal** (apps/web `src/components/intake/`, client-intake U3): "Find support" in the header, the mobile menu
  and the newsroom sidebar goes to `/find-support` and opens the modal once that page shows; the home page's hero
  button opens it in place. The Get in Touch page (`/contact`) opens it by itself once the page has loaded. A new-tab click or no JavaScript simply reaches `/find-support`. The form is loaded
  in the background when the page is idle, so it opens at once. X, Escape (in the page or the form) and the backdrop
  close it; focus stays inside while open and returns to the link after. Closing keeps what was typed; after a sent
  request the next opening starts afresh. Full screen under 640px. `NEXT_PUBLIC_INTAKE_APP_URL` (default
  `https://app.remontaservices.com.au`) names the app; messages from any other origin are ignored.
- **Thank-you**: `/get-started/thank-you` repeats the api's accepted message and offers the client sign-up.
- **Sign-up prefill** (`apps/app/src/features/intake/handoff.ts`): once the api accepts the intake, who is filling it in,
  names, email, mobile, organisation (coordinator) and funding are kept in that browser tab's `sessionStorage` for an
  hour, never in a link or on the server. `/registration/clients` reads them, skips its welcome and opens at step 3
  (relationship and funding for someone acting for another person; the account step otherwise), and clears them once
  the account is made. The receipt email's link opens a new tab, so it starts empty. On Vercel previews inside the
  modal the two sites differ (`vercel.app` is a public suffix), so the prefill may not carry over there.

## Endpoint

| | |
|---|---|
| Route | `POST /v1/intakes/client` (`packages/api-contract/src/intake.contract.ts`, `submitClientIntake`) |
| Access | public (`public-endpoints.json`) |
| Bot check | reCAPTCHA v3, action `client_intake`, fails closed |
| Limits | 5 per hour per IP, 300 per hour overall; body at most 8 KB |
| Success | `202 { status: "accepted", message: "Thank you. Our client care team will contact you within 1 business day." }` |
| Errors | `400` with `error.fields` naming the field (the schema, `localityId`, `services`, `serviceSubcategories`); `403` CAPTCHA refused; `429` limit; `503` CAPTCHA or database unavailable |

### Body (`packages/schemas/src/schema/clientIntakeSchema.ts`)

| Field | Rule |
|---|---|
| `submittedBy` | `SELF` \| `FAMILY` \| `COORDINATOR` |
| `organisationName` | optional, up to 100; stored for `COORDINATOR` only |
| `firstName`, `lastName` | the person filling it in; the sign-up's name rule |
| `email` | trimmed, lower-cased |
| `mobile` | an Australian mobile, stored as E.164 (`+614…`) |
| `participantFirstName`, `participantLastName` | required unless `SELF`; stored only when not `SELF` |
| `localityId` | an `au_localities` id from `GET /v1/localities` |
| `services` | 1–10 catalogue category ids, no repeats |
| `serviceSubcategories` | optional, up to 30 subcategory ids of the chosen services |
| `fundingType` | `NDIS` \| `AGED_CARE` \| `INSURANCE` \| `PRIVATE` \| `OTHER` (the database's `FundingType`) |
| `startTiming` | `ASAP` \| `WITHIN_MONTH` \| `EXPLORING` |
| `note` | optional, up to 1,000 characters; blank is not given |
| `consentContact` | `true` |
| `consentWordingVersion` | `client-intake-contact-v1` |
| `captchaToken` | added by the form engine |

The words for each choice (`INTAKE_*_LABELS`) live in the same file: the form shows them, the team's email repeats them.

## Table `client_intakes` (migration `20261220120000_client_intakes`)

One row per request: the body's fields as stored above, plus `id` (cuid) and `createdAt`. FK `localityId` →
`au_localities` (suburbs are retired, never deleted). Index on `createdAt`. Enums `IntakeSubmitter`, `IntakeStartTiming`.
No account, no link to `users`. Retention: 24 months, then deleted (a later unit; O6).

## Configuration

| Variable | Where | Value |
|---|---|---|
| `INTAKE_NOTIFY_TO` | `infra/lib/stages.ts` (both stages) | `clientcare@remontaservices.com.au` (default too) |
| `INTAKE_SUBJECT_PREFIX` | `infra/lib/stages.ts` | staging `[STAGING]` (user O3: test requests reach the same inbox), prod empty |

Locally `EMAIL_MODE=log` prints both emails instead of sending them.

## Source files

| Topic | File |
|---|---|
| Contract | `packages/api-contract/src/intake.contract.ts` |
| Body schema, labels | `packages/schemas/src/schema/clientIntakeSchema.ts` |
| Handler | `apps/api/src/modules/intake/intake.handlers.ts` |
| Transaction | `apps/api/src/modules/intake/application/submit-intake.ts` |
| Event | `apps/api/src/modules/intake/domain/events.ts` |
| Emails | `apps/api/src/modules/notifications/intake-emails.ts` (templates' `layout`, `button`, `escapeHtml`) |
| Prisma model, migration | `packages/db/prisma/schema.prisma` (`ClientIntake`), `packages/db/prisma/migrations/20261220120000_client_intakes/` |
| Tests | `apps/api/test/intake/` (units; `intake.int.test.ts` on PostGIS), `packages/api-contract/test/intake.test.ts`, `packages/schemas/src/schema/clientIntakeSchema.test.ts` |
| Page, definition | `apps/app/src/app/get-started/` (page, thank-you), `apps/app/src/features/forms/definitions/clientIntake.ts`, `ClientIntakeWizard.tsx` |
| Modal messages, framing | `apps/app/src/features/intake/` (`embed.ts`, `IntakeFrameBridge.tsx`), `apps/app/src/config/intakeFrame.ts` |
| Field kinds `choice`, `longText`, `showWhen` | `packages/form-engine/src/` (`types.ts`, `kinds.ts`, `form.ts`), `apps/app/src/components/ui/form-wizard/fields.tsx`, `apps/app/src/features/forms/FormWizard.tsx` |
| Page tests | `apps/app/src/features/forms/clientIntake.test.ts`, `apps/app/src/config/intakeFrame.test.ts`, `packages/form-engine/test/choice-showwhen.test.ts` |
| OpenAPI | `packages/api-contract/openapi.json` (`pnpm --filter @remonta/api-contract openapi`) |

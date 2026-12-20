# Requirements: client-intake (a public intake form, no account needed)

Opened 2026-12-20. Record branch `aidlc/client-intake` (from `aidlc/share-profile-resume` `6862638`, `main` `3822df1` merged in).

## Goal

A person looking for support, or someone acting for them, leaves basic details without creating an account. Remonta's
client care team is emailed and follows up. Afterwards the person may go on to sign up. This form takes over the Zoho
"Referral & Service Request Form"; the Zoho form and its two pages stay as they are.

## Today (targeted inventory, `main` `3822df1`)

- **Client calls to action** on apps/web all go to app `/registration/clients` (hand-built react-hook-form; posts to the
  Next routes `/api/auth/register/client|coordinator`; reads no prefill). `completingFormAs`: `self | coordinator`
  (`client` commented out); funding `ndis | aged-care | insurance | private | other`.
- **Zoho referral form**: iframe on web `/registration/user` and app `/registration/client`; nothing links to either.
- **apps/api patterns to copy**: public POST with CAPTCHA (`submitWorkerRegistration`: `bot.captcha`, ip + global limits,
  `audit`); one transaction for row + audit + `enqueue` (`register-worker.ts`); outbox payloads carry ids only;
  `notification.handlers.ts` + `templates.ts` + `Mailer` (`EMAIL_MODE=log` locally). No handler mails a fixed internal
  address yet; no config variable for one.
- **Form engine kinds**: text, email, phone, password, locality, services, photo, consent, agreement, emailCode. **No
  single choice and no long text.** A kind = `kinds.ts` entry + one component in `fields.tsx` + one `FieldSlot` case.
- **Database**: `FundingType { NDIS AGED_CARE INSURANCE PRIVATE OTHER }` exists; `au_localities` for the suburb.
- **apps/app middleware** guards only `/dashboard`, `/admin`, `/apply`: a new page is public without changes.

## Functional requirements (proposed)

- **R1 The form**, a form-engine definition on a public apps/app page (`/get-started`, O5), one or two screens:
  1. Who is filling it in: *myself* / *a family member or carer* / *a support coordinator* (new `choice` kind).
  2. Coordinator only: organisation name (optional).
  3. Contact: first name, last name, phone (AU mobile), email.
  4. O1: the participant's first and last name, when not *myself*.
  5. Suburb (`locality`).
  6. Support needed (`services`, the live catalogue).
  7. Funding: NDIS / Aged care / Insurance / Private / Other (`choice`; the `FundingType` values).
  8. When: as soon as possible / within a month / just exploring (`choice`).
  9. Anything else, optional, up to 1,000 characters (new `longText` kind).
  10. Consent to be contacted, linking the Privacy Policy (`consent`).
  No NDIS number, date of birth or health details: those belong to the sign-up.
- **R2 The endpoint**: `POST /v1/intakes/client`, public, reCAPTCHA action `client_intake`, 5 per hour per IP and 300
  per hour overall, 8 KB body, audit `CLIENT_INTAKE_RECEIVED`. Answers 202 `accepted`. One transaction: the row, the
  audit row, the outbox event `ClientIntakeReceived { intakeId }`.
- **R3 The table** `client_intakes`: the answers above, the consent wording version, `createdAt`. Expand-only migration
  with a `down.sql`.
- **R4 The email to the team**: the outbox handler reads the row and sends every answer to `INTAKE_NOTIFY_TO`
  (production `clientcare@remontaservices.com.au`; staging O3), reply-to the person's email. Retried by the outbox.
- **R5 O2**: a short "we've received your request" email to the person.
- **R6 After submitting**: a thank-you page ("Our client care team will contact you within 1 business day") with
  "Create your account" to `/registration/clients`. O4: whether the sign-up is prefilled.
- **R7 Buttons on the marketing site** point to the form: `/find-support` (top and bottom), the home search results,
  the worker profile pop-up, the area pages. Header *Sign Up* and the coordinator pages unchanged; the Zoho pages
  unchanged.
- **R8 Docs**: `docs/intake/README.md` (flow, endpoint, table, email), in the same PR as the code.

## Not in this cycle

Admin dashboard list of intakes; Zoho CRM records; matching an intake to an account created later; the contact form's
dropped mobile number (separate one-line fix).

## Open questions

- **O1** Ask the participant's name when a family member or coordinator fills it in?
- **O2** Send the person a confirmation email?
- **O3** Staging (every preview) emails: to whom? Not clientcare, or the team receives test requests.
- **O4** Prefill the client sign-up from the intake now (the hand-built sign-up learns to read it), or later?
- **O5** Page address `app.remontaservices.com.au/get-started`.
- **O6** How long intake rows are kept (personal data with no account behind it): proposed 24 months, then deleted by
  a scheduled job (a later unit).

## Decisions (user, 2026-12-20)

- Earlier: email only (no admin list, no Zoho CRM); production inbox `clientcare@remontaservices.com.au`; coordinators
  as an option; the Zoho pages unchanged.
- **O1 yes**: the participant's first and last name when a family member or coordinator fills it in.
- **O2 yes**: a confirmation email to the person.
- **O3 clientcare@ on staging too**: `INTAKE_NOTIFY_TO` is `clientcare@remontaservices.com.au` on both stages; on
  staging the subject starts `[STAGING]`.
- **O4 later**: the thank-you button opens the normal sign-up; prefill is a follow-up.
- O5 (`/get-started`) and O6 (24 months, a later unit): proposed defaults, awaiting approval with the plan.
- **Modal (2026-12-20)**: the form opens in a modal on the marketing site, not as a page a visitor is sent to. The modal
  shows the apps/app form (`/get-started`) in a frame allowed only to Remonta's own sites (`frame-ancestors`); the same
  form stays reachable as a page by direct link. Clicking **Find Support** opens the modal **instantly**, with an **X** to
  close it: the frame is loaded in the background once the page is idle, so it is ready on the click. The thank-you shows
  inside the modal; "Create your account" opens the sign-up in the main window. Phones: full screen.
  To settle in U3: which buttons open the modal (header "Find support" and the hero today go to `/find-support`).
- O5 `/get-started` and O6 (24 months, later unit) accepted with the plan; **step 1 approved to start**.

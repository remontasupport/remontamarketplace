# 01 — The sign-up flow

## 1. One backend

`/registration/worker` (`apps/app/src/app/registration/worker/page.tsx`) renders the form engine wizard
(`features/forms/FormWizard.tsx`), which sends every call to `apps/api` on Cloud Run (§2 below). The api is
named by two public variables, read on the server per request (`apps/app/src/lib/registration-backend.ts`):

| Variable | Production | Vercel Preview |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | the `prod` Cloud Run service | the `staging` service |
| `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` | the production v3 key | the staging key (`vercel.app`) |

If either is missing the page renders "Sign-up is temporarily unavailable" and logs which variable, instead
of a form that cannot work. There is no other sign-up path: the pre-S1 page, its routes
(`POST /api/auth/register-async`, `POST /api/auth/check-email`) and the Upstash switch `switch:registration`
were removed on 2026-10-02, after the api had served production since that morning. History:
`aidlc-docs/archive/s1-worker-registration/` and [03 §5](03-data-model.md#5-legacy-sign-up-historical).

## 2. Step by step

| # | Screen (form step) | The worker does | Call to apps/api | Writes? |
|---|---|---|---|---|
| 0 | "Welcome to Remonta" intro | Clicks Continue; a notice says "Before you begin, please have your ABN handy. You’ll need it in the final step of the sign-up process." **Proceed** starts the form, **Cancel** closes the notice | — | — |
| 1 | "Where are you located?" | Types 2+ letters of a suburb or postcode, picks one | `GET /v1/localities?q=…` (debounced 300 ms, every keystroke) | no |
| 2 | "Please provide your details" | Types first name, last name, mobile | — | — |
| 2 | (same) | Types a valid email (checked once typing pauses for half a second, or when the field is left; **Send code** is enabled as soon as the address is free) | `POST /v1/registrations/worker/email-availability` | no |
| 2 | (same) | Clicks **Send code** (only if the address is available) | `POST /v1/registrations/worker/email-codes` (with a reCAPTCHA token) → a signed ticket | no (an email is sent) |
| 2 | (same) | Types the 6-digit code, clicks **Verify** | `POST /v1/registrations/worker/email-codes/verify` | no |
| 2 | (same) | Types the password (enabled only after the email is verified) | — | — |
| 3 | "What services can you offer?" | Picks **one** service (2026-11-19: once one is ticked the others are dimmed and cannot be picked until it is un-ticked; more are added on the dashboard); sub-services through a dialog. A "Please Note:" dialog then lists what the service will ask for, in the dashboard's groups (Compliance, Trainings with the NDIS induction modules, the service's documents, Additional credentials; a conditional item such as a driver's licence marked "if applicable"), from `GET /v1/service-requirements`, and points to Compliance on the dashboard. No dialog when the service asks for nothing. While Cleaning Services or Home and Yard Maintenance is ticked, a blue note: "Some jobs require your own tools, so please be ready to bring them." (display only; the tools are on the dashboard, worker-tools) | `GET /v1/service-categories` (once, cached) | no |
| 4 | Photo + consent | Uploads a photo | `POST …/photo-tickets` → the browser POSTs the file straight to the bucket (a progress bar) → `POST …/photo-confirmations` → `photoUploadId` (U3; HEIC is refused on the device) | **yes**: `registration_photo_uploads` (+ the file in the bucket until the sign-up claims it) |
| 4 | (same) | Ticks the consent, clicks Next | — | — |
| 5 | "Contractor Agreement" | Fills the dashboard's ABN agreement (name prefilled from step 2, ABN checked on the device: 11 digits + the ATO check, GST, address), signs, ticks the agreement box, clicks **Sign & Accept Agreement**: the browser builds the signed PDF | `POST …/agreement-tickets` → the browser POSTs the PDF straight to the bucket → the step shows "Agreement signed" | no (the file waits in the bucket's staging area) |
| 5 | (same) | Clicks **Complete Signup** | `POST /v1/registrations/worker` (with a fresh reCAPTCHA token and `agreement`) | **yes**: everything in [03 §2](03-data-model.md#2-tables-written-by-a-sign-up), the signed agreement included |
| 6 | `/registration/worker/success` | — | — | — |

**signup-abn-agreement (2026-11-19):** the notice and step 5 are the wizard's (`workerRegistration.ts`: `intro.notice`,
the `agreement` field kind); the agreement form and its PDF are the dashboard's own (`ContractAgreementForm`,
`buildContractPdf`), so the file is the one the dashboard's signing makes. The signature, the ABN and the upload id are
never kept in the on-device draft. Reference: [02 §4.6c](02-api-reference.md).

**A shared job link (2026-12-01):** `?apply=<job>` (the jobs row's id or its Zoho id) is carried from the login page's
**Worker** button through the sign-up to `/registration/worker/success?apply=…`, whose **Login here** goes to
`/login?apply=…`; signing in then opens that job's Apply modal on the dashboard. It never enters the request body
(`WorkerRegistrationWizard.tsx` adds it to `successRedirect` only; `apps/app/src/lib/applyLink.ts`).

After step 5 the account exists and can sign in at once; its dashboard shows the agreement signed, with the file. Emails and other follow-ups run in the
background from the outbox ([05](05-events-and-emails.md)).

### What the page keeps between visits

Nothing. The wizard keeps its progress in the tab's `sessionStorage` only: a page refresh or the offline
pause restores the step and the answers, and closing the tab or the browser deletes them, so a worker who
comes back later starts at step 1. Even within the tab the email verification (ticket and code) and the
password are never saved. Until 2026-10-02 the draft lived in `localStorage` and survived closing the
browser; an entry left by that release is deleted the first time the form loads.

### reCAPTCHA badge

Google's floating badge is hidden on every page (`app/globals.css`), and no replacement branding line is shown:
a product decision of 2026-10-02, made knowing that Google's terms ask for the "protected by reCAPTCHA" line
when the badge is hidden. reCAPTCHA itself still runs on the wizard.

### Text diagram

```
Browser (Vercel page)                         apps/api (Cloud Run)                     Postgres / Blob / Resend
---------------------                         --------------------                     ------------------------
suburb typing  ----- GET /v1/localities ----->  in-memory suburb list (from au_localities)
email blur     ----- POST email-availability ->  SELECT users (lower(email))           read
Send code      ----- POST email-codes ------->   sign ticket, send email  ------------> Resend (email)
Verify         ----- POST email-codes/verify ->  check ticket (no storage)
services step  ----- GET service-categories ->  SELECT Category + Subcategory          read
photo          ----- POST photo-tickets ------>  sign a policy (nothing stored)
               ----- POST file to the bucket --> (storage enforces key, type, size, expiry)
               ----- POST photo-confirmations -> inspect + 16 bytes, INSERT registration_photo_uploads
Complete       ----- POST /v1/registrations/worker
                                               validate, check ticket, breach check,
                                               ONE transaction ----------------------> users, worker_profiles, worker_services,
                                                                                       worker_locations, worker_onboarding,
                                                                                       worker_onboarding_transitions,
                                                                                       registration_photo_uploads (claim),
                                                                                       audit_logs, outbox_events
               <---- 202 accepted ------------
                                               outbox dispatcher (background) --------> Resend (welcome email)
```

## 3. Rules the flow guarantees

| Rule | Meaning |
|---|---|
| R1 no enumeration | The **submit** answers the same `202` for a new and an existing email; the password is hashed in both cases so timing is similar. (The availability check on step 2 does reveal existence — a deliberate decision, 2026-09-28.) |
| R2 truthful | The 202 message says the account is ready; it is. |
| R3 atomic | Every row of a sign-up commits together or not at all. |
| R4 photo claimed once | A staged photo can be used by one sign-up, within 24 h of upload. |
| R5 retry-safe | A browser retry after a commit lands in R1 (no second account, no notice email). |
| R6 email verified | The submit carries the code's ticket; the server re-checks it against the body's email before anything else. The code must be entered within 10 minutes; once verified, the proof holds for 24 hours more, so a slow sign-up is not sent back to verify (2026-11-19). |
| R7 signed agreement | With `agreement` (signup-abn-agreement; optional until the wizard sends it), the signed Contractor Agreement PDF and the ABN are recorded with the account, as the dashboard's signing records them; an existing email or any refusal leaves no file. |

## 4. Where it runs

| Piece | Where |
|---|---|
| The page | Vercel, project `remonta-app` |
| apps/api staging | `https://remonta-api-staging-154148201608.australia-southeast1.run.app` (Cloud Run, project `remonta-api-510206`), database = Neon branch `rehearse-w1` |
| apps/api production | Cloud Run service `remonta-api` — **not deployed yet** |
| Deploys | Merge to `main` → GitHub Actions `deploy-api` → staging. Production only by a manual promotion (`workflow_dispatch`, stage = prod). |

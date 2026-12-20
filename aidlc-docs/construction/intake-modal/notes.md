# U3 intake-modal: construction notes

Branch `feat/intake-modal`, commit `5d408a7` (2026-12-20), on `main` `497a419` (U2 merged as #201; U1 api promoted to prod).

## Production check before U3
- prod api: `/v1/health` 200; `POST /v1/intakes/client {}` -> 403 (CAPTCHA), the route exists.
- app `/get-started` 200 with `frame-ancestors 'self' https://www.remontaservices.com.au https://remontaservices.com.au`.

## Decided while building
- Every "Find support" link opens the modal (header, mobile menu, hero, newsroom sidebar); `/find-support` stays for
  search engines, new-tab clicks and no-JavaScript.
- Found: the app's global header also rendered on `/get-started` (two headers on the page, one inside the modal);
  `/get-started` added to ConditionalHeader's exclusions.
- In a frame: body measured and `min-h-screen` off (else the modal only grows); Escape inside the frame -> `close` message.

## Tried locally (web :3001 framing app :3000)
- preload on idle (frame present before any click); open from hero and header; height 632 -> 784 when the participant
  fields appear; Escape from inside the form closes; X closes; focus returns to the link; body scroll restored;
  answers kept across close and reopen.
- Not tried: the phone layout (Chrome would not narrow the window); a submission through the modal (local api had no
  database).

## Why not on a preview
The web preview frames the production app (its default), whose frame-ancestors exclude `*.vercel.app` by design; the
app's own previews sit behind Vercel's login, which a cross-site frame cannot pass. So the modal is proven locally and
then on production after the merge (rollback: Vercel promote of the previous `remontamarketplace` deployment).

## Production checklist (to record)
- [ ] home page: Find support (hero and header) opens the modal at once; X and Escape close it
- [ ] one submission through the modal with an internal email: thank-you inside the modal, both emails
- [ ] phone: the modal fills the screen; the mobile menu's Find support opens it
- [ ] Create your account opens the sign-up in the main window, prefilled

## After merge (2026-12-20)
- #202 (U3) and #203 (`abaf44c`, "Find support goes to its page first") on `main` `ce9f234`; Vercel production success.
- Fix #203, from user feedback: from another page the header's Find support opened the modal over that page. Now the
  header, mobile menu and newsroom sidebar go to `/find-support` and open the modal 350 ms after it paints; the hero
  opens in place.
- Live check from `/contact`: frame preloaded (`app.remontaservices.com.au/get-started?embed=1`, allowed by the
  production frame-ancestors); click -> `/find-support` with the modal closed, then open 350 ms later, form shown.
- Still to record: a submission through the live modal, the phone layout.
- Also made for the user: a printable PDF of the form (logo header, same wording, signature/date), kept outside the
  repository.

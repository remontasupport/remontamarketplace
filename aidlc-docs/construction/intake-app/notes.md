# U2 intake-app: construction notes

Branch `feat/intake-app`, commit `35a4501` (2026-12-20), on `main` `fc5721f` (U1 merged as #200).

## Built
- form-engine: `choice`, `longText`, `showWhen` (shown, checked and sent only for some options of a choice). The
  refinement uses `when: () => true` because Zod skips object refinements once any field has a type error.
- app: `/get-started` (+ `?embed=1`), `/get-started/thank-you`, frame-ancestors (prod: app + marketing site; elsewhere
  also `*.vercel.app`, localhost), height/done postMessage, "Create your account" `target=_top`.

## Gates (local)
- form-engine 89 · app quality OK (ts 52 known, eslint 256 known, 849 tests) · app build OK (`/get-started` dynamic).
- Local run not possible: the dev Neon branch was unreachable from this machine. Preview against staging instead.

## U1 on staging
- deploy-api for `fc5721f` succeeded: staging `/v1/health` 200; `POST /v1/intakes/client {}` -> 403 (CAPTCHA), not 404.

## Preview checklist (to record)
- [ ] `/get-started` on the PR preview loads; four steps; who-it-is-for shows/hides the right fields
- [ ] a full submission with an internal email: 202, thank-you page, `[STAGING]` team email to clientcare@, receipt
- [ ] response headers carry the frame-ancestors policy
- [ ] production domain unchanged

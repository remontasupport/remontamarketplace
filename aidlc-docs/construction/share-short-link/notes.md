# U3 share-code-column and U4 share-short-link: built 2026-12-17

Why: the long link looks like a scam to clients, and the Zoho rich text name does not copy as a link. Approved by the
user: `/p/<first name>-<last initial>-<code>`, the new column, the link preview.

- U3 `feat/share-code-column` `a8078738`: `worker_profiles."shareCode"` (database default, unique), @ignore in Prisma.
- U4 `feat/share-short-link` `4d3f7d0f` (on top of U3): the short page, the button, the long links redirect, the preview.
- Checks: api gate (1,269 tests; database tests in CI only), app gate (837), app build, invalid links on a local build.

Release order (strict):
1. U3 PR, CI green (its database test), merge; deploy-api puts the column on staging.
2. Staging healthy, then promote that api image to prod (full sha): the column reaches the production database.
3. The user confirms the column on production (read-only query).
4. U4 PR, preview checks, merge. Merged before step 3, every app read of a whole worker profile fails.
5. The two n8n workflows read "shareCode" (no key); test, then the bulk update.

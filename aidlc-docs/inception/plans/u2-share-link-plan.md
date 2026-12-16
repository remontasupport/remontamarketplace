# Plan: U2 `share-link-app` (a permanent share link, saved in Zoho by n8n)

Draft 2026-12-16, waiting for approval. Starts after U1 (the layout) is merged. `apps/app` only; no database change.

**Link:** `/share/profile/<worker_profiles.id>-<code>`, code = HMAC-SHA256(key, worker_profiles.id), lower-case hex.

## Decisions (user, 2026-12-16)
- The URL carries the `worker_profiles` id; the link is permanent, so it can be saved in Zoho.
- One default key for all profiles, set once; n8n mixes it with each worker's id, so each link has its own code.

## Proposed
1. `lib/shareToken.ts`: make and check the code (constant-time compare). Key: `SHARE_LINK_KEY`, used for nothing else;
   no fallback: without it no link is made or opened.
2. `/api/share/generate`: the admin button returns the same link n8n builds (user id -> profile id lookup).
3. `/api/share/profile`: opens the new links; old 30-day links keep working until they expire.
4. A worker whose account is not ACTIVE: the link does not open.
5. The page asks search engines not to list it.
6. Religion and cultural background are not read for the shared page (proposed default). The Apply image keeps them.
7. The share dialog's wording: the 30-day text goes.

Accepted: one worker's link cannot be cancelled alone; a new key breaks every saved link (n8n must rerun).

Tests: a known id/key/code shared with n8n; another worker's code refused; a changed code refused; no key; suspended;
an old link. Release: the key in Vercel (Preview and Production, different values) before the merge; then n8n.

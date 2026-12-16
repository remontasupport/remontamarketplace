# Share profile link (cycle closed 2026-12-17)

**Goal (user, 2026-12-16):** the shared profile link has the layout of the image sent when a worker applies. Extended by
the user to a permanent link saved in Zoho by n8n, then to a short one clients would trust.

| PR | Content |
|---|---|
| #194 `30396d5` (U1) | The shared page prints `ProfileResume`, one column on phones; no full last name in the response |
| #195 `cba2cf4` (U2) | A permanent link (profile id + HMAC under `SHARE_LINK_KEY`); active accounts only; not listed by search engines. Superseded by U4 the next day |
| #196 `e8a9d8e` (U3) | `worker_profiles."shareCode"`, made by the database; 1,988 of 1,988 workers have one on production |
| #197 `5b6801f` (U4) | `/p/<first name>-<last initial>-<code>` with a link preview; the long links lead to it |

Outside the repository: the n8n 3-minute sync and a bulk update by email write the short link to Zoho `Profile_Link`
(in place of the admin link). Both read `shareCode`; no key.

Decisions (user): stack on phones; religion and cultural background stay; permanent links; no separate Zoho field.

Records: `inception/`, `construction/<unit>/notes.md`, `aidlc-state-at-close.md`; the conversation in `aidlc-docs/audit.md`.

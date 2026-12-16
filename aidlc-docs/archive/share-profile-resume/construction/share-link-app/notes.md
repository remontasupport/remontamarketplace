# share-link-app: built 2026-12-16

`feat/share-link-permanent` `b1dc08b4`, on top of `feat/share-profile-resume` `9b68a8b9` (merge that first). Local, not pushed.

- Built as planned, except: **religion and cultural background stay** on the shared page (user).
- `SHARE_LINK_KEY` needs 32+ characters. Recipe and test value: `docs/admin/README.md` section 6.
- Checks: app quality gate passed (838 tests, 8 skipped); app build passed; the n8n snippet gives the app's code.

Release order: (1) the layout PR merged; (2) SHARE_LINK_KEY in Vercel, Preview and Production with different values;
(3) push, PR, preview: the button's link opens, an altered link is refused, a suspended worker's link is refused, an old
link opens; (4) merge; (5) one n8n link compared with the button's and opened; (6) n8n writes the links to Zoho.
Later: remove the old token code 30 days after the production release.

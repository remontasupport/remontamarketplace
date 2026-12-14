# Requirements: document-expiry (draft, 2026-12-14)

**Goal (user):** "analyze the file/image upload in the compliance of the worker ... extract the expiry dates of the
documents and store to its column", with Claude as the reader.

Inventory: `../reverse-engineering/document-expiry-inventory.md`. The column exists: `verification_requirements."expiresAt"`.

## Requirements

- **R1 Read on upload.** After a worker's compliance document is confirmed, apps/api sends the file to Claude
  (`claude-opus-5-5`, structured output) in the background (outbox): the expiry date, the document type it sees,
  and a confidence. The worker's upload never waits for it and never fails because of it.
- **R2 Store.** The result is stored on the row: `metadata.expiryExtraction` = { date, confidence, model, readAt,
  outcome }, and `expiresAt` per the rule chosen in O2/O3.
- **R3 Only types that expire.** Types with no printed expiry (birth certificate, utility bill, bank statement,
  contract, Code of Conduct, police check unless O4 says otherwise) are not sent.
- **R4 Admin sees the source.** The admin compliance page shows whether a date was typed by the worker, read by
  Claude (with confidence), or set by an admin; the admin can still correct it.
- **R5 Existing documents.** A backfill reads documents already uploaded (dry run by default, `--apply` to write,
  a report), like the earlier backfills.
- **R6 Safety.** Retries with back-off; a daily cap; a kill switch (`EXPIRY_EXTRACTION=off|report|apply`, staging
  `report` first); local runs never call Claude; HEIC converted before sending; files over Claude's limit skipped.
- **R7 Secrets and cost.** `ANTHROPIC_API_KEY` per stage in Secret Manager; a monthly spend limit in the Claude
  Console. Estimate: about 1-3 thousand input tokens per image page, so roughly 1-3 cents per document.

## Open questions (the user decides)

- **O1 Privacy.** Identity documents (passport, licence, visa, Medicare) would be sent to Anthropic. Allowed, or
  only screening checks and certificates?
- **O2 Worker-typed vs read date.** For `right-to-work` the worker types the date. When Claude reads a different
  one: keep the worker's and flag it for the admin (recommended), or overwrite?
- **O3 When to write `expiresAt`.** A date in the past or a low-confidence read can make an approved worker lapsed
  and notify Zoho. Recommended: write only a high-confidence future date; otherwise store the read in metadata and
  flag it for the admin.
- **O4 Police check.** No expiry is printed. Leave it empty, or store issue date + N years (which N)?
- **O5 Backfill scope.** All existing documents, or only those with `expiresAt` empty? (The user runs a read-only
  count on production first; the assistant may not read production data.)
- **O6 Service qualification documents** (certificates under services): include them in this cycle, or compliance only?

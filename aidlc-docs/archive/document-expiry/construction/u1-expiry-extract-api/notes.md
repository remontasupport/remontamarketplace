# U1 `expiry-extract-api` construction notes (2026-12-14)

Branch `feat/expiry-extract-api` from `main` `5d331fc`.

## What was built

| File | Content |
|---|---|
| `apps/api/src/modules/worker/domain/expiry-reading.ts` | `expiryReadable` (D1, D3, D4: the types read), `expiryReadSchema`, `decideExpiry` (D2: write only into an empty column, high confidence, a real date after today and at most 15 years ahead; equal = CONFIRMED, different = FLAGGED `differs`) |
| `apps/api/src/modules/worker/adapters/expiry-reader.ts` | the `ExpiryReader` port; `ClaudeExpiryReader`: `@anthropic-ai/sdk` 1.20, `claude-opus-5-5`, effort low, structured output, the fixed system prompt (cached; the document is data, never instructions), server-side refusal fallback (`fallbacks: 'default'`); refusal -> refused, 400 -> unreadable, cut-off / non-JSON / off-schema -> throw (retry) |
| `apps/api/src/modules/worker/outbox/document-expiry-reader.ts` | the `DocumentRecorded` handler: off, stale upload, idempotent, daily cap (SKIPPED), legacy row (UNREADABLE no-file), image -> upright JPEG 2000 px (sharp), PDF up to 20 MB; one guarded UPDATE (jsonb_set of `metadata.expiryExtraction`, `expiresAt` only while empty and the upload unchanged) |
| `domain/events.ts` | `DOCUMENT_RECORDED` + payload `{requirementId, uploadId}` |
| `application/compliance-documents.ts`, `service-documents.ts` | `readsExpiry` on the targets (catalogue `hasExpiration` read with the target); the event queued in the record's transaction. **Behaviour change:** a new service document clears the row's old `expiresAt` (as compliance documents always did) |
| `main.ts` | a second `OutboxDispatcher` holding only `DocumentRecorded` (batch = `EXPIRY_EXTRACTION_CONCURRENCY`, 120 s handler timeout); the main dispatcher never claims it |
| `config/config.ts` | `EXPIRY_EXTRACTION` off/report/apply (default off), `ANTHROPIC_API_KEY` (`off` = none; required unless off), `EXPIRY_EXTRACTION_DAILY_CAP` 300, `EXPIRY_EXTRACTION_CONCURRENCY` 2 |
| `infra/lib/stages.ts` (+ rendered YAML, bootstrap, README) | secret `ANTHROPIC_API_KEY` per stage; `EXPIRY_EXTRACTION=report` on both stages |
| `.env.example`, `scripts/local/run-api.sh` | off locally: real workers' documents never leave the machine |
| `docs/worker/README.md` | section "Expiry dates read by Claude" |

## Gates (local, 2026-12-14)

- `pnpm --filter @remonta/api run quality`: exit 0; 1,293 tests pass (20 new in `test/worker/document-expiry.test.ts`,
  1 in `config.test.ts`); 288 database tests skipped locally (no PostGIS on this machine): the new database cases in
  `compliance-documents.int.test.ts` (event queued for WWCC, none for the police check; the handler on PostGIS writes
  once, then flags `differs` and keeps an admin's date) and `service-documents.int.test.ts` (the old expiry cleared, the
  event queued) run in CI's API Quality.
- `pnpm --filter @remonta/infra run quality`: 43 pass (render drift included).
- Lockfile: the SDK brings `@opentelemetry/api`, which Next's optional peer now resolves to in apps/app and apps/web.

## Release order (strict)

1. **The user** creates a Claude API account (platform.claude.com), a monthly spend limit, and a key per stage.
2. **Secrets before the merge** (a missing secret stops the revision from starting; Cloud Run keeps the old one):
   `remonta-api-staging-ANTHROPIC_API_KEY` and `remonta-api-ANTHROPIC_API_KEY` (version 1, no trailing newline,
   label remonta-stage, secretAccessor for the stage's `-run` account, as the n8n secrets).
3. PR -> CI (the database tests) -> merge -> staging deploys with `EXPIRY_EXTRACTION=report`.
4. Staging check (preview checklist + this unit): upload a test WWCC / licence image and a PDF as a staging-only worker;
   the row's `metadata.expiryExtraction` appears within a minute (`WOULD_WRITE` or `FLAGGED`), `expiresAt` untouched;
   a police check queues nothing; logs `document-expiry` carry no document content.
5. Promote the merge sha to prod (`report`). After a period of reports the user reviews, `apply` (a one-line change in
   `stages.ts`, its own PR).
6. Rollback: the previous image; queued `DocumentRecorded` events stay PENDING under an image that has no handler for
   them (the dispatcher claims only known types) and are read once a revision with the handler runs again.

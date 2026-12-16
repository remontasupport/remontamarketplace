# Execution plan: document-expiry (2026-12-14; D1-D4 decided, O5 open)

| Unit | Branch | Content | Release |
|---|---|---|---|
| U1 `expiry-extract-api` | `feat/expiry-extract-api` | `@anthropic-ai/sdk` in apps/api; one adapter `ExpiryReader` (Claude, structured output, refusal and error handling; a fake for tests); outbox event `DocumentRecorded` written by `recordComplianceDocument` and the service-document confirm (D4); handler reads the bucket object (HEIC converted), calls the reader, writes `metadata.expiryExtraction` and `expiresAt` per O2/O3; `EXPIRY_EXTRACTION` mode, daily cap; docs `docs/worker/README.md` | Secrets first (`ANTHROPIC_API_KEY`, staging `report`); merge -> staging check on test uploads; promote |
| U2 `expiry-backfill` | same or `feat/expiry-backfill` | `pnpm --filter @remonta/api backfill:expiry` (dry run, `--apply`, `--report=`), paced, the same reader | Run on staging copy, then production by the user |
| U3 `expiry-admin-app` | `feat/expiry-admin-app` | the admin compliance page shows the date's source and confidence and the flagged reads; the old Next.js update-expiry route moves to an apps/api contract entry (audited) | After U1 is promoted |

Reuse: the outbox and its retry/bulkhead (`job-apply-webhook.ts`), the bucket read (`service-documents.ts`), the
image conversion (`photo-process.ts`), the backfill pattern (`backfill:onboarding`). No new table.

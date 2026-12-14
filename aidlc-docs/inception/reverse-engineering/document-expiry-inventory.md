# Targeted inventory: worker compliance documents and their expiry (2026-12-14, `main` `5d331fc`)

## Where the file and the date live

- **Table** `verification_requirements` (`VerificationRequirement`): one row per document type per worker. The column
  **`expiresAt` (timestamp, nullable, indexed) already exists**. The file is in the private bucket
  (`metadata.storageKey`, `contentType`, `fileName`, `uploadId`); legacy rows may hold a Vercel Blob `documentUrl`.
  `document_versions` copies `expiresAt` when a row is replaced or deleted.
- **Catalogue** `Document.hasExpiration` (boolean) marks catalogue documents that expire.

## How a document arrives today (apps/api)

1. Ticket: `issueUploadTicket` (service-documents.ts): a signed POST to the private bucket, up to 50 MB
   (`DOCUMENT_MAX_BYTES`), types `application/pdf`, `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif`
   (`packages/schemas/src/document-type.ts`, checked by magic bytes at the staging check).
2. Confirm: `complianceTargetOf` + `recordComplianceDocument` (`apps/api/src/modules/worker/application/compliance-documents.ts`):
   the row is written with `status = SUBMITTED`, the review fields cleared, `expiresAt` = the **worker-typed**
   `expiryDate` or null, and the worker moved to `PENDING_REVIEW`. The replaced row becomes a `document_versions` row.
3. Service qualification documents (`SERVICE_QUALIFICATION`) use their own entry (service-documents.ts); registration
   expiries for nursing / therapeutic services sit in the service metadata (`worker.sections.ts`, `expiryDate`).

## Who types an expiry today

- **Worker**: only `right-to-work` requires it (`expiryRequired`, `domain/compliance-documents.ts`); the generic step
  and `StepRightToWork.tsx` send `expiryDate`. Every other type is saved with `expiresAt = null`.
- **Admin**: `POST /api/admin/compliance/:id/:documentId/update-expiry` (an **old Next.js route** on `authPrisma`, not
  on apps/api) sets any row's `expiresAt`, from `/admin/compliance/[id]`.

## Who reads `expiresAt` (what a written date changes)

- **Onboarding stage** (`modules/onboarding/domain/stage.ts`, `initial-marker.ts`): an APPROVED requirement counts as
  current only while `expiresAt` is null or in the future; a past date makes it lapsed.
- **Reconciler** (every 5 min) and **completion-sync** job: rows whose `expiresAt` just passed are re-evaluated, so
  `setupProgress` and the Zoho webhook (`WorkerAccountDetailsChanged`) can fire.
- Worker views (`complianceView`), the admin compliance page, document history.

**Consequence:** a wrong date written by an extractor is not cosmetic: a past date can turn an approved worker's
compliance incomplete and notify Zoho.

## Document types (`COMPLIANCE_DOCUMENTS`) and whether they normally carry an expiry

| Type | Expiry printed? |
|---|---|
| Passport, Driver's License (both), Medicare Card, Proof of Working Rights / Right to Work (visa) | Yes |
| Working with Children Check, NDIS Worker Screening Check | Yes (card/letter expiry) |
| National Police Check | No: an issue date only (validity is a policy, e.g. 3 years) |
| Birth Certificate, Utility Bill, Bank Statement | No |
| Trainings (Infection Control, NDIS modules, ...), Contract, Code of Conduct | Usually no; certificates such as First Aid/CPR (catalogue, `hasExpiration`) do |

## Constraints for an AI extractor

- No LLM code in the repository yet. apps/api is TypeScript (NestJS): `@anthropic-ai/sdk`, model `claude-opus-5-5`.
- Claude reads PDF and JPEG/PNG/WEBP (GIF) directly; **HEIC/HEIF must be converted first** (the photo pipeline
  already converts images in apps/api).
- The outbox (transaction + retries + bulkhead) is the established way to do slow outside work after a save
  (`job-apply-webhook.ts`, `WorkerAccountDetailsChanged`).
- Local runs send nothing outside (`scripts/local/dev-env.sh`); staging runs on a copy of **real** workers' data.
- Identity documents are among the most sensitive data held (passport, licence, visa).

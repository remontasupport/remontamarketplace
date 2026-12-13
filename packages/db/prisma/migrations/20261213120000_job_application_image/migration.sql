-- apply-profile-image U1 (D8): the dashboard Apply on apps/api. The application keeps the key of the JPEG of the
-- profile the worker saw (in the private bucket, `applications/<profileId>/<uploadId>.jpg`; null when the browser could
-- not make one), and the apply is audited with its own action.
-- Expand-only: a nullable column (no rewrite, no default) and an enum value; the previous api image and the app's
-- Next route never read or write either, and n8n's reads of job_applications are unchanged. Rollback: down.sql.
ALTER TABLE "job_applications" ADD COLUMN IF NOT EXISTS "profileImageKey" TEXT;
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'JOB_APPLICATION';

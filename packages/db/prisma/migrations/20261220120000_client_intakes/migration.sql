-- client-intake U1 (2026-12-20): requests left on the public intake form, without an account (POST /v1/intakes/client).
-- Expand-only: a new table, two new enums and one new audit action; nothing existing changes. The previous api image
-- never reads or writes them. The table is empty at creation, so a plain CREATE INDEX takes no time.
-- Rollback: down.sql (drops the table: the intakes received meanwhile go; their emails were already sent).
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'CLIENT_INTAKE_RECEIVED';

CREATE TYPE "IntakeSubmitter" AS ENUM ('SELF', 'FAMILY', 'COORDINATOR');

CREATE TYPE "IntakeStartTiming" AS ENUM ('ASAP', 'WITHIN_MONTH', 'EXPLORING');

CREATE TABLE "client_intakes" (
    "id" TEXT NOT NULL,
    "submittedBy" "IntakeSubmitter" NOT NULL,
    "organisationName" TEXT,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "participantFirstName" TEXT,
    "participantLastName" TEXT,
    "localityId" INTEGER NOT NULL,
    "services" TEXT[],
    "serviceSubcategories" TEXT[],
    "fundingType" "FundingType" NOT NULL,
    "startTiming" "IntakeStartTiming" NOT NULL,
    "note" TEXT,
    "consentWordingVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "client_intakes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "client_intakes_createdAt_idx" ON "client_intakes"("createdAt");

-- Suburbs are never deleted (retired instead), so RESTRICT never fires in practice.
ALTER TABLE "client_intakes" ADD CONSTRAINT "client_intakes_localityId_fkey" FOREIGN KEY ("localityId") REFERENCES "au_localities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

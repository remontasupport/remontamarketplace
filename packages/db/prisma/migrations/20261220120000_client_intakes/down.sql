-- Reverse of client-intake U1. The intakes received since the release are lost (their emails were already sent).
-- The audit action stays: Postgres cannot drop an enum value without rebuilding the type, and audit_logs rows written
-- with it are the record of the submissions.
DROP TABLE IF EXISTS "client_intakes";
DROP TYPE IF EXISTS "IntakeStartTiming";
DROP TYPE IF EXISTS "IntakeSubmitter";

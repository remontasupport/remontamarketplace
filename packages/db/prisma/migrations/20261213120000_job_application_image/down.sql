-- Reverse of job_application_image. The images themselves stay in the bucket until the retention job (90 days) or a
-- manual delete of `applications/`. The enum value stays: Postgres cannot drop one without rebuilding the type, and
-- audit_logs rows written with it are the record of who applied (an unused value is harmless to the previous image).
ALTER TABLE "job_applications" DROP COLUMN IF EXISTS "profileImageKey";

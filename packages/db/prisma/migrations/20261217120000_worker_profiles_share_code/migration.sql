-- share-profile-resume U3: the random ending of a worker's short share link (/p/<name>-<shareCode>), read by the app
-- and by n8n (which saves the link in Zoho). 14 hex digits from a v4 UUID's random tail: 56 bits. The database makes
-- it, so every writer of worker_profiles, old images included, gives a new worker one.
-- Expand-only. A default that differs per row rewrites the table under a lock: about 1,800 rows, well under a second;
-- "updatedAt" is not touched, so no sync re-sends every worker. The previous images ignore the column.
-- Cancelling one worker's link: UPDATE worker_profiles SET "shareCode" = DEFAULT WHERE id = ...;
-- Rollback: down.sql (every short link stops opening, for good: the codes cannot be made again).
ALTER TABLE "worker_profiles"
  ADD COLUMN "shareCode" TEXT NOT NULL DEFAULT "right"(replace((gen_random_uuid())::text, '-'::text, ''::text), 14);
CREATE UNIQUE INDEX "worker_profiles_shareCode_key" ON "worker_profiles"("shareCode");

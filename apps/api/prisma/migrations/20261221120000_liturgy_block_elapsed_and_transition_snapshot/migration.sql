-- AlterTable
ALTER TABLE "liturgy" ADD COLUMN "last_transition" JSONB;

-- AlterTable
ALTER TABLE "liturgy_block" ADD COLUMN "elapsed_seconds" INTEGER;

-- Backfill
UPDATE "liturgy_block"
SET "elapsed_seconds" = "duration_seconds" + "variance_seconds"
WHERE "variance_seconds" IS NOT NULL;

-- AlterTable
ALTER TABLE "liturgy"
    ADD COLUMN "ends_at" TIMESTAMPTZ(6),
    ADD COLUMN "screen_lead_minutes" SMALLINT NOT NULL DEFAULT 0;

-- Backfill
UPDATE "liturgy" AS l
SET "ends_at" = COALESCE(a."ends_at", l."starts_at" + INTERVAL '2 hours')
FROM "liturgy" AS self
LEFT JOIN "agenda_event" AS a ON a."id" = self."agenda_event_id"
WHERE self."id" = l."id";

ALTER TABLE "liturgy" ALTER COLUMN "ends_at" SET NOT NULL;

-- DropIndex
DROP INDEX "liturgy_return_screen_id_key";

-- CreateIndex
CREATE INDEX "liturgy_return_screen_id_idx" ON "liturgy"("return_screen_id");

-- CreateTable
CREATE TABLE "liturgy_viewer" (
    "liturgy_id" UUID NOT NULL,
    "credential_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "liturgy_viewer_pkey" PRIMARY KEY ("liturgy_id","credential_id")
);

-- CreateIndex
CREATE INDEX "liturgy_viewer_credential_id_idx" ON "liturgy_viewer"("credential_id");

-- AddForeignKey
ALTER TABLE "liturgy_viewer" ADD CONSTRAINT "liturgy_viewer_liturgy_id_fkey" FOREIGN KEY ("liturgy_id") REFERENCES "liturgy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "liturgy_viewer" ADD CONSTRAINT "liturgy_viewer_credential_id_fkey" FOREIGN KEY ("credential_id") REFERENCES "credential"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill
INSERT INTO "liturgy_viewer" ("liturgy_id", "credential_id")
SELECT l."id", c."id"
FROM "liturgy" AS l
CROSS JOIN "credential" AS c
WHERE c."can_view_liturgy" = true
  AND l."timer_status" <> 'FINISHED';

-- AlterTable
ALTER TABLE "credential" DROP COLUMN "can_view_liturgy";

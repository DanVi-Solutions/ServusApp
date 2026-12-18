-- CreateEnum
CREATE TYPE "LiturgyDisplayFocus" AS ENUM ('TIMER', 'CLOCK');

-- AlterTable
ALTER TABLE "department" ADD COLUMN "has_return_screens" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "return_screen" (
    "id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "token" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "return_screen_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "return_screen_name_key" ON "return_screen"("name");

-- CreateIndex
CREATE UNIQUE INDEX "return_screen_token_key" ON "return_screen"("token");

-- AlterTable
ALTER TABLE "liturgy"
    ADD COLUMN "agenda_event_id" UUID,
    ADD COLUMN "name" VARCHAR(80),
    ADD COLUMN "starts_at" TIMESTAMPTZ(6),
    ADD COLUMN "return_screen_id" UUID,
    ADD COLUMN "finished_at" TIMESTAMPTZ(6),
    ADD COLUMN "display_focus" "LiturgyDisplayFocus" NOT NULL DEFAULT 'TIMER',
    ADD COLUMN "notice_text" VARCHAR(160),
    ADD COLUMN "notice_sent_at" TIMESTAMPTZ(6);

-- Backfill
UPDATE "liturgy" AS l
SET "name" = COALESCE(a."name", s."name"),
    "starts_at" = COALESCE(a."starts_at", s."schedule_at"),
    "agenda_event_id" = s."agenda_event_id"
FROM "schedule" AS s
LEFT JOIN "agenda_event" AS a ON a."id" = s."agenda_event_id"
WHERE s."id" = l."schedule_id";

UPDATE "liturgy"
SET "agenda_event_id" = NULL
WHERE "id" IN (
    SELECT "id"
    FROM (
        SELECT "id", ROW_NUMBER() OVER (PARTITION BY "agenda_event_id" ORDER BY "created_at") AS "rank"
        FROM "liturgy"
        WHERE "agenda_event_id" IS NOT NULL
    ) AS ranked
    WHERE ranked."rank" > 1
);

UPDATE "liturgy" SET "finished_at" = "updated_at" WHERE "timer_status" = 'FINISHED';

ALTER TABLE "liturgy"
    ALTER COLUMN "name" SET NOT NULL,
    ALTER COLUMN "starts_at" SET NOT NULL;

-- DropForeignKey
ALTER TABLE "liturgy" DROP CONSTRAINT "liturgy_schedule_id_fkey";

-- DropIndex
DROP INDEX "liturgy_schedule_id_key";

-- AlterTable
ALTER TABLE "liturgy" DROP COLUMN "schedule_id",
DROP COLUMN "published";

-- CreateIndex
CREATE UNIQUE INDEX "liturgy_agenda_event_id_key" ON "liturgy"("agenda_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "liturgy_return_screen_id_key" ON "liturgy"("return_screen_id");

-- CreateIndex
CREATE INDEX "liturgy_starts_at_idx" ON "liturgy"("starts_at");

-- AddForeignKey
ALTER TABLE "liturgy" ADD CONSTRAINT "liturgy_agenda_event_id_fkey" FOREIGN KEY ("agenda_event_id") REFERENCES "agenda_event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "liturgy" ADD CONSTRAINT "liturgy_return_screen_id_fkey" FOREIGN KEY ("return_screen_id") REFERENCES "return_screen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

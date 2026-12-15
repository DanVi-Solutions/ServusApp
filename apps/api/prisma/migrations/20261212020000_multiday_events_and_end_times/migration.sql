ALTER TABLE "agenda_event" ADD COLUMN "ends_at" TIMESTAMPTZ(6);
UPDATE "agenda_event" SET "ends_at" = "starts_at" + INTERVAL '100 minutes' WHERE "ends_at" IS NULL;
ALTER TABLE "agenda_event" ALTER COLUMN "ends_at" SET NOT NULL;

ALTER TABLE "recurring_event" ADD COLUMN "end_times" VARCHAR(5)[] NOT NULL DEFAULT ARRAY[]::VARCHAR(5)[];

ALTER TABLE "schedule"
  ADD COLUMN "ends_at" TIMESTAMPTZ(6),
  ADD COLUMN "is_multi_day" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "parent_schedule_id" UUID;

UPDATE "schedule" SET "ends_at" = "schedule_at" + INTERVAL '100 minutes' WHERE "ends_at" IS NULL;
ALTER TABLE "schedule" ALTER COLUMN "ends_at" SET NOT NULL;

CREATE INDEX "schedule_parent_schedule_id_schedule_at_idx" ON "schedule"("parent_schedule_id", "schedule_at");

ALTER TABLE "schedule" ADD CONSTRAINT "schedule_parent_schedule_id_fkey"
  FOREIGN KEY ("parent_schedule_id") REFERENCES "schedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

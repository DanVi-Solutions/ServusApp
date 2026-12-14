ALTER TABLE "agenda_event_department" ADD COLUMN "lead_minutes" INTEGER NOT NULL DEFAULT 0;

UPDATE "agenda_event_department" AS d
SET "lead_minutes" = 60
FROM "agenda_event" AS e
WHERE e."id" = d."agenda_event_id" AND e."advance_schedules_by_one_hour";

ALTER TABLE "agenda_event" DROP COLUMN "advance_schedules_by_one_hour";

-- Unify SCHEDULE_REMINDER_PENDING and SCHEDULE_REMINDER_CONFIRMED into SCHEDULE_REMINDER
CREATE TYPE "WhatsAppEventKey_new" AS ENUM (
  'SCHEDULE_ASSIGNED',
  'SCHEDULE_REMINDER',
  'SCHEDULE_RESCHEDULED',
  'SCHEDULE_CANCELLED',
  'SCHEDULE_UNASSIGNED',
  'CHANGE_REQUEST_RECEIVED',
  'CHANGE_REQUEST_ACCEPTED',
  'CHANGE_REQUEST_REJECTED',
  'ASSIGNMENT_DECLINED',
  'UNAVAILABILITY_CONFLICT'
);

ALTER TABLE "whatsapp_delivery"
  ALTER COLUMN "event_key" TYPE "WhatsAppEventKey_new"
  USING (
    CASE
      WHEN "event_key"::text IN ('SCHEDULE_REMINDER_PENDING', 'SCHEDULE_REMINDER_CONFIRMED')
        THEN 'SCHEDULE_REMINDER'
      ELSE "event_key"::text
    END
  )::"WhatsAppEventKey_new";

DROP TYPE "WhatsAppEventKey";

ALTER TYPE "WhatsAppEventKey_new" RENAME TO "WhatsAppEventKey";

UPDATE "whatsapp_config"
SET
  "developer_disabled_events" = COALESCE(
    (
      SELECT ARRAY_AGG(DISTINCT mapped ORDER BY mapped)
      FROM (
        SELECT CASE
          WHEN elem IN ('SCHEDULE_REMINDER_PENDING', 'SCHEDULE_REMINDER_CONFIRMED') THEN 'SCHEDULE_REMINDER'
          ELSE elem
        END AS mapped
        FROM UNNEST("developer_disabled_events") AS elem
      ) sub
    ),
    ARRAY[]::VARCHAR(40)[]
  ),
  "admin_disabled_events" = COALESCE(
    (
      SELECT ARRAY_AGG(DISTINCT mapped ORDER BY mapped)
      FROM (
        SELECT CASE
          WHEN elem IN ('SCHEDULE_REMINDER_PENDING', 'SCHEDULE_REMINDER_CONFIRMED') THEN 'SCHEDULE_REMINDER'
          ELSE elem
        END AS mapped
        FROM UNNEST("admin_disabled_events") AS elem
      ) sub
    ),
    ARRAY[]::VARCHAR(40)[]
  )
WHERE
  "developer_disabled_events" && ARRAY['SCHEDULE_REMINDER_PENDING', 'SCHEDULE_REMINDER_CONFIRMED']::VARCHAR(40)[]
  OR "admin_disabled_events" && ARRAY['SCHEDULE_REMINDER_PENDING', 'SCHEDULE_REMINDER_CONFIRMED']::VARCHAR(40)[];

UPDATE "department_whatsapp_policy"
SET
  "disabled_events" = COALESCE(
    (
      SELECT ARRAY_AGG(DISTINCT mapped ORDER BY mapped)
      FROM (
        SELECT CASE
          WHEN elem IN ('SCHEDULE_REMINDER_PENDING', 'SCHEDULE_REMINDER_CONFIRMED') THEN 'SCHEDULE_REMINDER'
          ELSE elem
        END AS mapped
        FROM UNNEST("disabled_events") AS elem
      ) sub
    ),
    ARRAY[]::VARCHAR(40)[]
  )
WHERE
  "disabled_events" && ARRAY['SCHEDULE_REMINDER_PENDING', 'SCHEDULE_REMINDER_CONFIRMED']::VARCHAR(40)[];

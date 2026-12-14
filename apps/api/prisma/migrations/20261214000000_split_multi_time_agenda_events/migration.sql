DO $$
DECLARE
  tz CONSTANT TEXT := 'America/Sao_Paulo';
  ev RECORD;
  slot TEXT;
  local_day DATE;
  slot_start TIMESTAMPTZ;
  new_id UUID;
BEGIN
  FOR ev IN SELECT * FROM "agenda_event" WHERE cardinality("times") > 1 LOOP
    local_day := (ev."starts_at" AT TIME ZONE tz)::date;

    FOREACH slot IN ARRAY ev."times"[2:cardinality(ev."times")] LOOP
      new_id := gen_random_uuid();
      slot_start := (local_day + slot::time) AT TIME ZONE tz;

      INSERT INTO "agenda_event" (
        "id", "name", "description", "location", "starts_at", "ends_at", "times",
        "published", "advance_schedules_by_one_hour", "created_by_id", "created_at", "updated_at"
      ) VALUES (
        new_id, ev."name", ev."description", ev."location", slot_start, slot_start + INTERVAL '100 minutes', ARRAY[slot]::VARCHAR(5)[],
        ev."published", ev."advance_schedules_by_one_hour", ev."created_by_id", ev."created_at", CURRENT_TIMESTAMP
      );

      INSERT INTO "agenda_event_department" ("agenda_event_id", "department_id", "synced_slots")
      SELECT new_id, "department_id",
             CASE WHEN slot = ANY("synced_slots") THEN ARRAY[slot]::VARCHAR(5)[] ELSE ARRAY[]::VARCHAR(5)[] END
      FROM "agenda_event_department"
      WHERE "agenda_event_id" = ev."id";

      UPDATE "schedule"
      SET "agenda_event_id" = new_id
      WHERE "agenda_event_id" = ev."id" AND "agenda_slot" = slot;
    END LOOP;

    UPDATE "agenda_event"
    SET "times" = ARRAY[ev."times"[1]]::VARCHAR(5)[],
        "ends_at" = "starts_at" + INTERVAL '100 minutes'
    WHERE "id" = ev."id";

    UPDATE "agenda_event_department"
    SET "synced_slots" = CASE
      WHEN ev."times"[1] = ANY("synced_slots") THEN ARRAY[ev."times"[1]]::VARCHAR(5)[]
      ELSE ARRAY[]::VARCHAR(5)[]
    END
    WHERE "agenda_event_id" = ev."id";
  END LOOP;
END $$;

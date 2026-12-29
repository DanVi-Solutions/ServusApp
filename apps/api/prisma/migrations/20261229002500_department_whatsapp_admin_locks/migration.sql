ALTER TABLE "department_whatsapp_policy"
  ADD COLUMN "admin_enabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "admin_disabled_events" VARCHAR(40)[] NOT NULL DEFAULT ARRAY[]::VARCHAR(40)[];

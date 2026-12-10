ALTER TABLE "system_config"
  ADD COLUMN "check_in_code_hash" CHAR(64),
  ADD COLUMN "check_in_code_encrypted" TEXT,
  ADD COLUMN "check_in_code_updated_at" TIMESTAMPTZ(6);

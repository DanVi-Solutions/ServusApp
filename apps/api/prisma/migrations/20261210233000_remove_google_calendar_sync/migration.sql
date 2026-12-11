-- DropForeignKey
ALTER TABLE "google_calendar_connection" DROP CONSTRAINT IF EXISTS "google_calendar_connection_credential_id_fkey";

-- AlterTable
ALTER TABLE "credential_schedule" DROP COLUMN IF EXISTS "google_calendar_event_id";

-- DropTable
DROP TABLE IF EXISTS "google_calendar_connection";

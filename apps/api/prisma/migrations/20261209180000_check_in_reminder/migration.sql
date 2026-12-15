ALTER TYPE "NotificationType" ADD VALUE 'CHECK_IN_REMINDER';

ALTER TABLE "credential_schedule" ADD COLUMN "check_in_reminder_sent_at" TIMESTAMPTZ(6);

-- CreateEnum
CREATE TYPE "WhatsAppEventKey" AS ENUM ('SCHEDULE_ASSIGNED', 'SCHEDULE_REMINDER_PENDING', 'SCHEDULE_REMINDER_CONFIRMED', 'SCHEDULE_RESCHEDULED', 'SCHEDULE_CANCELLED', 'SCHEDULE_UNASSIGNED', 'CHANGE_REQUEST_RECEIVED', 'CHANGE_REQUEST_ACCEPTED', 'CHANGE_REQUEST_REJECTED', 'ASSIGNMENT_DECLINED', 'UNAVAILABILITY_CONFLICT');

-- CreateEnum
CREATE TYPE "WhatsAppDeliveryStatus" AS ENUM ('QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'BLOCKED_BUDGET');

-- AlterTable
ALTER TABLE "credential" ADD COLUMN "whatsapp_notifications_enabled" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "whatsapp_config" (
    "id" VARCHAR(32) NOT NULL DEFAULT 'default',
    "developer_master_enabled" BOOLEAN NOT NULL DEFAULT true,
    "admin_master_enabled" BOOLEAN NOT NULL DEFAULT true,
    "unit_cost_cents" INTEGER NOT NULL DEFAULT 5,
    "monthly_budget_cents" INTEGER,
    "developer_disabled_events" VARCHAR(40)[] NOT NULL DEFAULT ARRAY[]::VARCHAR(40)[],
    "admin_disabled_events" VARCHAR(40)[] NOT NULL DEFAULT ARRAY[]::VARCHAR(40)[],
    "developer_updated_at" TIMESTAMPTZ(6),
    "admin_updated_at" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "whatsapp_config_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "whatsapp_config_unit_cost_non_negative" CHECK ("unit_cost_cents" >= 0),
    CONSTRAINT "whatsapp_config_monthly_budget_non_negative" CHECK ("monthly_budget_cents" IS NULL OR "monthly_budget_cents" >= 0)
);

-- CreateTable
CREATE TABLE "department_whatsapp_policy" (
    "department_id" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "disabled_events" VARCHAR(40)[] NOT NULL DEFAULT ARRAY[]::VARCHAR(40)[],
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "department_whatsapp_policy_pkey" PRIMARY KEY ("department_id")
);

-- CreateTable
CREATE TABLE "whatsapp_delivery" (
    "id" UUID NOT NULL,
    "year_month" CHAR(7) NOT NULL,
    "event_key" "WhatsAppEventKey" NOT NULL,
    "template_name" VARCHAR(80) NOT NULL,
    "department_id" UUID,
    "credential_id" UUID,
    "recipient_phone_hash" CHAR(64) NOT NULL,
    "idempotency_key" VARCHAR(128),
    "provider_message_id" VARCHAR(160),
    "status" "WhatsAppDeliveryStatus" NOT NULL DEFAULT 'QUEUED',
    "billable" BOOLEAN NOT NULL DEFAULT true,
    "pricing_category" VARCHAR(32),
    "estimated_cost_cents" INTEGER NOT NULL DEFAULT 0,
    "error_code" VARCHAR(40),
    "error_message" VARCHAR(255),
    "sent_at" TIMESTAMPTZ(6),
    "delivered_at" TIMESTAMPTZ(6),
    "read_at" TIMESTAMPTZ(6),
    "failed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "whatsapp_delivery_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "whatsapp_delivery_estimated_cost_non_negative" CHECK ("estimated_cost_cents" >= 0)
);

-- CreateTable
CREATE TABLE "whatsapp_monthly_summary" (
    "id" UUID NOT NULL,
    "year_month" CHAR(7) NOT NULL,
    "total_attempted" INTEGER NOT NULL DEFAULT 0,
    "total_sent" INTEGER NOT NULL DEFAULT 0,
    "total_delivered" INTEGER NOT NULL DEFAULT 0,
    "total_read" INTEGER NOT NULL DEFAULT 0,
    "total_failed" INTEGER NOT NULL DEFAULT 0,
    "total_blocked_budget" INTEGER NOT NULL DEFAULT 0,
    "billable_count" INTEGER NOT NULL DEFAULT 0,
    "estimated_cost_cents" INTEGER NOT NULL DEFAULT 0,
    "budget_cents_snapshot" INTEGER,
    "by_department" JSONB NOT NULL DEFAULT '[]',
    "by_event" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "whatsapp_monthly_summary_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_delivery_idempotency_key_key" ON "whatsapp_delivery"("idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_delivery_provider_message_id_key" ON "whatsapp_delivery"("provider_message_id");

-- CreateIndex
CREATE INDEX "whatsapp_delivery_year_month_status_idx" ON "whatsapp_delivery"("year_month", "status");

-- CreateIndex
CREATE INDEX "whatsapp_delivery_year_month_department_id_idx" ON "whatsapp_delivery"("year_month", "department_id");

-- CreateIndex
CREATE INDEX "whatsapp_delivery_year_month_event_key_idx" ON "whatsapp_delivery"("year_month", "event_key");

-- CreateIndex
CREATE INDEX "whatsapp_delivery_created_at_idx" ON "whatsapp_delivery"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_monthly_summary_year_month_key" ON "whatsapp_monthly_summary"("year_month");

-- AddForeignKey
ALTER TABLE "department_whatsapp_policy" ADD CONSTRAINT "department_whatsapp_policy_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "department"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_delivery" ADD CONSTRAINT "whatsapp_delivery_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_delivery" ADD CONSTRAINT "whatsapp_delivery_credential_id_fkey" FOREIGN KEY ("credential_id") REFERENCES "credential"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Enable Row Level Security
ALTER TABLE "whatsapp_config" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "department_whatsapp_policy" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "whatsapp_delivery" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "whatsapp_monthly_summary" ENABLE ROW LEVEL SECURITY;

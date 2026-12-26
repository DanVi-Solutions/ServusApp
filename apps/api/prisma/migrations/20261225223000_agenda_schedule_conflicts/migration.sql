-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'AGENDA_SCHEDULE_CONFLICT';

-- CreateEnum
CREATE TYPE "AgendaScheduleConflictStatus" AS ENUM ('PENDING', 'KEPT_BOTH');

-- CreateTable
CREATE TABLE "agenda_schedule_conflict" (
    "id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "agenda_schedule_id" UUID NOT NULL,
    "manual_schedule_id" UUID NOT NULL,
    "status" "AgendaScheduleConflictStatus" NOT NULL DEFAULT 'PENDING',
    "resolved_at" TIMESTAMPTZ(6),
    "resolved_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agenda_schedule_conflict_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agenda_schedule_conflict_department_id_status_idx" ON "agenda_schedule_conflict"("department_id", "status");

-- CreateIndex
CREATE INDEX "agenda_schedule_conflict_status_idx" ON "agenda_schedule_conflict"("status");

-- CreateIndex
CREATE UNIQUE INDEX "agenda_schedule_conflict_agenda_schedule_id_manual_schedule_key" ON "agenda_schedule_conflict"("agenda_schedule_id", "manual_schedule_id");

-- AddForeignKey
ALTER TABLE "agenda_schedule_conflict" ADD CONSTRAINT "agenda_schedule_conflict_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "department"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agenda_schedule_conflict" ADD CONSTRAINT "agenda_schedule_conflict_agenda_schedule_id_fkey" FOREIGN KEY ("agenda_schedule_id") REFERENCES "schedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agenda_schedule_conflict" ADD CONSTRAINT "agenda_schedule_conflict_manual_schedule_id_fkey" FOREIGN KEY ("manual_schedule_id") REFERENCES "schedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agenda_schedule_conflict" ADD CONSTRAINT "agenda_schedule_conflict_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "credential"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "monthly_report_snapshot" (
    "id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "year_month" CHAR(7) NOT NULL,
    "schedules_count" INTEGER NOT NULL DEFAULT 0,
    "published_schedules" INTEGER NOT NULL DEFAULT 0,
    "filled_schedules" INTEGER NOT NULL DEFAULT 0,
    "total_assignments" INTEGER NOT NULL DEFAULT 0,
    "confirmed_assignments" INTEGER NOT NULL DEFAULT 0,
    "checked_in_assignments" INTEGER NOT NULL DEFAULT 0,
    "declined_assignments" INTEGER NOT NULL DEFAULT 0,
    "pending_changes" INTEGER NOT NULL DEFAULT 0,
    "no_show_assignments" INTEGER NOT NULL DEFAULT 0,
    "active_members_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "monthly_report_snapshot_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "monthly_report_snapshot_year_month_idx" ON "monthly_report_snapshot"("year_month");

CREATE UNIQUE INDEX "monthly_report_snapshot_department_id_year_month_key" ON "monthly_report_snapshot"("department_id", "year_month");

ALTER TABLE "monthly_report_snapshot" ADD CONSTRAINT "monthly_report_snapshot_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "department"("id") ON DELETE CASCADE ON UPDATE CASCADE;

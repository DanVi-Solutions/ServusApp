-- CreateTable
CREATE TABLE "notification_schedule" (
    "notification_id" UUID NOT NULL,
    "schedule_id" UUID NOT NULL,

    CONSTRAINT "notification_schedule_pkey" PRIMARY KEY ("notification_id","schedule_id")
);

-- CreateIndex
CREATE INDEX "notification_schedule_schedule_id_idx" ON "notification_schedule"("schedule_id");

-- AddForeignKey
ALTER TABLE "notification_schedule" ADD CONSTRAINT "notification_schedule_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "notification"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_schedule" ADD CONSTRAINT "notification_schedule_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "schedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notification_schedule" ENABLE ROW LEVEL SECURITY;

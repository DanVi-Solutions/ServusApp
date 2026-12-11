-- CreateEnum
CREATE TYPE "LiturgyTimerStatus" AS ENUM ('IDLE', 'RUNNING', 'PAUSED', 'FINISHED');

-- AlterTable
ALTER TABLE "department" ADD COLUMN "has_liturgy" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "department_single_has_liturgy" ON "department" ("has_liturgy") WHERE ("has_liturgy" = true);

-- CreateTable
CREATE TABLE "liturgy" (
    "id" UUID NOT NULL,
    "schedule_id" UUID NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "timer_status" "LiturgyTimerStatus" NOT NULL DEFAULT 'IDLE',
    "active_block_id" UUID,
    "block_started_at" TIMESTAMPTZ(6),
    "block_elapsed_seconds" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "liturgy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "liturgy_block" (
    "id" UUID NOT NULL,
    "liturgy_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL DEFAULT 0,
    "title" VARCHAR(120) NOT NULL,
    "duration_seconds" INTEGER NOT NULL,
    "responsible" VARCHAR(80),
    "notes" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "liturgy_block_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "liturgy_schedule_id_key" ON "liturgy"("schedule_id");

-- CreateIndex
CREATE INDEX "liturgy_block_liturgy_id_position_idx" ON "liturgy_block"("liturgy_id", "position");

-- AddForeignKey
ALTER TABLE "liturgy" ADD CONSTRAINT "liturgy_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "schedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "liturgy_block" ADD CONSTRAINT "liturgy_block_liturgy_id_fkey" FOREIGN KEY ("liturgy_id") REFERENCES "liturgy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "liturgy" ADD COLUMN "control_started_at" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "liturgy_run" (
    "id" UUID NOT NULL,
    "liturgy_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL,
    "finished_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "liturgy_run_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "liturgy_run_block" (
    "id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "duration_seconds" INTEGER NOT NULL,
    "variance_seconds" INTEGER,
    "responsible" VARCHAR(80),
    "notes" VARCHAR(255),

    CONSTRAINT "liturgy_run_block_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "liturgy_run_liturgy_id_started_at_idx" ON "liturgy_run"("liturgy_id", "started_at");

-- CreateIndex
CREATE INDEX "liturgy_run_block_run_id_position_idx" ON "liturgy_run_block"("run_id", "position");

-- AddForeignKey
ALTER TABLE "liturgy_run" ADD CONSTRAINT "liturgy_run_liturgy_id_fkey" FOREIGN KEY ("liturgy_id") REFERENCES "liturgy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "liturgy_run_block" ADD CONSTRAINT "liturgy_run_block_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "liturgy_run"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill
UPDATE "liturgy"
SET "control_started_at" = COALESCE("block_started_at", "updated_at")
WHERE "timer_status" IN ('RUNNING', 'PAUSED');

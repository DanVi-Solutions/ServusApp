-- AlterTable
ALTER TABLE "credential"
ADD COLUMN "credential_number_encrypted" TEXT,
ADD COLUMN "credential_number_expires_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "refresh_token"
ADD COLUMN "previous_token_hash" VARCHAR(255),
ADD COLUMN "rotated_at" TIMESTAMPTZ(6);

-- CreateIndex
CREATE UNIQUE INDEX "refresh_token_previous_token_hash_key" ON "refresh_token"("previous_token_hash");

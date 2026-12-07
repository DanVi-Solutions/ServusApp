-- Atualiza o CHECK constraint credential_number_storage para suportar códigos temporários
-- criptografados (credential_number_encrypted + credential_number_hash) mantendo
-- compatibilidade com registros legados ainda em PENDING/RECOVERING.

ALTER TABLE "credential"
  DROP CONSTRAINT IF EXISTS "credential_number_storage";

ALTER TABLE "credential"
  ADD CONSTRAINT "credential_number_storage"
  CHECK (
    (
      "status" IN ('PENDING', 'RECOVERING')
      AND (
        ("credential_number" IS NULL AND "credential_number_hash" IS NOT NULL AND "credential_number_encrypted" IS NOT NULL)
        OR ("credential_number" IS NOT NULL AND "credential_number_hash" IS NULL AND "credential_number_encrypted" IS NULL)
      )
    )
    OR ("status" = 'ACTIVE' AND "credential_number" IS NULL AND "credential_number_encrypted" IS NULL AND "credential_number_hash" IS NOT NULL)
    OR ("status" = 'INACTIVE' AND "credential_number" IS NULL AND "credential_number_encrypted" IS NULL)
  );

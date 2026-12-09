-- Telefone de contato da pessoa, no formato E.164 (ex.: +5561999998888).

ALTER TABLE "credential" ADD COLUMN "phone" VARCHAR(20);

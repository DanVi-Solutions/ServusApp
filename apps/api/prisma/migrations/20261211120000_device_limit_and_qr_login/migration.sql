CREATE TABLE "qr_login_request" (
    "id" UUID NOT NULL,
    "code_hash" CHAR(64) NOT NULL,
    "poll_token_hash" CHAR(64) NOT NULL,
    "user_agent" VARCHAR(255),
    "credential_id" UUID,
    "approved_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qr_login_request_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "qr_login_request_code_hash_key" ON "qr_login_request"("code_hash");

CREATE UNIQUE INDEX "qr_login_request_poll_token_hash_key" ON "qr_login_request"("poll_token_hash");

ALTER TABLE "qr_login_request" ADD CONSTRAINT "qr_login_request_credential_id_fkey" FOREIGN KEY ("credential_id") REFERENCES "credential"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DELETE FROM "refresh_token" WHERE "expires_at" <= CURRENT_TIMESTAMP;

DELETE FROM "refresh_token"
WHERE "id" IN (
    SELECT "id"
    FROM (
        SELECT
            "refresh_token"."id",
            ROW_NUMBER() OVER (
                PARTITION BY "refresh_token"."credential_id"
                ORDER BY COALESCE("refresh_token"."rotated_at", "refresh_token"."started_at") DESC
            ) AS "position"
        FROM "refresh_token"
        JOIN "credential" ON "credential"."id" = "refresh_token"."credential_id"
        WHERE "credential"."role" NOT IN ('ADMINISTRATOR', 'DEVELOPER')
    ) AS "ranked"
    WHERE "position" > 4
);

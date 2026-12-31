-- CreateEnum
CREATE TYPE "account_token_purpose" AS ENUM ('EMAIL_VERIFICATION', 'PASSWORD_RESET');

-- AlterTable
ALTER TABLE "users"
  ADD COLUMN "email_verified_at" TIMESTAMPTZ(3),
  ADD COLUMN "last_seen_at" TIMESTAMPTZ(3);

-- The accounts created before this rule keep working as they did.
UPDATE "users" SET "email_verified_at" = "created_at";

-- A refresh token lasts 30 days: the end of an open session gives its last renewal.
UPDATE "users" SET "last_seen_at" = "session"."seen_at"
FROM (
  SELECT "user_id", max("expires_at") - interval '30 days' AS "seen_at"
  FROM "refresh_tokens" WHERE "expires_at" > now() GROUP BY "user_id"
) AS "session"
WHERE "session"."user_id" = "users"."id";

-- CreateTable
CREATE TABLE "account_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "purpose" "account_token_purpose" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "account_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "account_tokens_token_hash_key" ON "account_tokens"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "account_tokens_user_id_purpose_key" ON "account_tokens"("user_id", "purpose");

-- AddForeignKey
ALTER TABLE "account_tokens" ADD CONSTRAINT "account_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The invitations already waiting get 14 days from now, like a new one.
ALTER TABLE "invitations" ADD COLUMN "expires_at" TIMESTAMPTZ(3);
UPDATE "invitations"
SET "expires_at" = CASE WHEN "status" = 'PENDING' THEN now() ELSE "created_at" END + interval '14 days';
ALTER TABLE "invitations" ALTER COLUMN "expires_at" SET NOT NULL;

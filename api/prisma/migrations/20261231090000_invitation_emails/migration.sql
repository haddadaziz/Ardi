-- AlterTable: empty for the invitations that were never sent by e-mail.
ALTER TABLE "invitations" ADD COLUMN "mailed_at" TIMESTAMPTZ(3);

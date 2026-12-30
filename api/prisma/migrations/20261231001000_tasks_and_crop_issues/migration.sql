-- CreateEnum
CREATE TYPE "crop_issue_kind" AS ENUM ('DISEASE', 'PEST');

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "herd_id" UUID,
ALTER COLUMN "parcel_id" DROP NOT NULL,
ALTER COLUMN "completed_at" SET DATA TYPE DATE;

-- CreateTable
CREATE TABLE "crop_issues" (
    "id" UUID NOT NULL,
    "parcel_id" UUID NOT NULL,
    "reported_by_id" UUID,
    "kind" "crop_issue_kind" NOT NULL,
    "name" TEXT NOT NULL,
    "severity" "severity_level" NOT NULL,
    "observed_on" DATE NOT NULL,
    "resolved_on" DATE,
    "notes" TEXT,

    CONSTRAINT "crop_issues_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "crop_issues_parcel_id_observed_on_idx" ON "crop_issues"("parcel_id", "observed_on");

-- CreateIndex
CREATE INDEX "crop_issues_reported_by_id_idx" ON "crop_issues"("reported_by_id");

-- CreateIndex
CREATE INDEX "tasks_herd_id_idx" ON "tasks"("herd_id");

-- AddForeignKey
ALTER TABLE "crop_issues" ADD CONSTRAINT "crop_issues_parcel_id_fkey" FOREIGN KEY ("parcel_id") REFERENCES "parcels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crop_issues" ADD CONSTRAINT "crop_issues_reported_by_id_fkey" FOREIGN KEY ("reported_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_herd_id_farm_id_fkey" FOREIGN KEY ("herd_id", "farm_id") REFERENCES "herds"("id", "farm_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Rules that the Prisma schema cannot express
ALTER TABLE "tasks"
  ADD CONSTRAINT "tasks_one_target" CHECK (num_nonnulls("parcel_id", "herd_id") = 1),
  ADD CONSTRAINT "tasks_type_of_target"
    CHECK ("type" = 'OTHER' OR ("herd_id" IS NOT NULL) = ("type" IN ('FEEDING', 'CLEANING')));

ALTER TABLE "crop_issues"
  ADD CONSTRAINT "crop_issues_dates_ordered" CHECK ("resolved_on" >= "observed_on");

ALTER TABLE "stock_movements"
  DROP CONSTRAINT "stock_movements_reason_of_type",
  ADD CONSTRAINT "stock_movements_reason_of_type"
    CHECK ("reason" = 'COUNT'
      OR ("type" = 'IN' AND "reason" IN ('INITIAL', 'PURCHASE', 'RETURN'))
      OR ("type" = 'OUT' AND "reason" IN ('USE', 'LOSS')));

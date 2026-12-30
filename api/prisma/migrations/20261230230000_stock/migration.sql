-- AlterEnum
ALTER TYPE "input_category" ADD VALUE 'FEED' BEFORE 'OTHER';
ALTER TYPE "input_category" ADD VALUE 'VETERINARY' BEFORE 'OTHER';

-- CreateEnum
CREATE TYPE "stock_reason" AS ENUM ('INITIAL', 'PURCHASE', 'USE', 'LOSS', 'COUNT');

-- AlterTable
ALTER TABLE "input_items"
  ADD COLUMN "is_archived" BOOLEAN NOT NULL DEFAULT false,
  ALTER COLUMN "unit_cost" SET DEFAULT 0,
  ALTER COLUMN "unit_cost" SET DATA TYPE DECIMAL(12,4);

-- AlterTable
-- No version of Ardi could write a movement before this one: the table is empty.
ALTER TABLE "stock_movements"
  ADD COLUMN "position" SERIAL NOT NULL,
  ADD COLUMN "recorded_by_id" UUID,
  ADD COLUMN "reason" "stock_reason" NOT NULL,
  ADD COLUMN "date" DATE NOT NULL,
  ADD COLUMN "notes" TEXT,
  ALTER COLUMN "unit_cost" SET DATA TYPE DECIMAL(12,4);

-- DropIndex
DROP INDEX "stock_movements_input_item_id_created_at_idx";

-- CreateIndex
CREATE UNIQUE INDEX "stock_movements_position_key" ON "stock_movements"("position");

-- CreateIndex
CREATE INDEX "stock_movements_input_item_id_position_idx" ON "stock_movements"("input_item_id", "position");

-- CreateIndex
CREATE INDEX "stock_movements_recorded_by_id_idx" ON "stock_movements"("recorded_by_id");

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Rules that the Prisma schema cannot express
CREATE UNIQUE INDEX "input_items_name_in_farm" ON "input_items" ("farm_id", lower("name"));

ALTER TABLE "stock_movements"
  ADD CONSTRAINT "stock_movements_reason_of_type"
    CHECK ("reason" = 'COUNT'
      OR ("type" = 'IN' AND "reason" IN ('INITIAL', 'PURCHASE'))
      OR ("type" = 'OUT' AND "reason" IN ('USE', 'LOSS')));

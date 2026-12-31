-- AlterTable: what the farm produces and keeps for itself.
ALTER TABLE "stock_movements"
  ADD COLUMN "harvest_lot_id" UUID,
  ADD COLUMN "harvest_kg" DECIMAL(12,3),
  ADD COLUMN "herd_id" UUID;

-- CreateIndex
CREATE INDEX "stock_movements_harvest_lot_id_idx" ON "stock_movements"("harvest_lot_id");

-- CreateIndex
CREATE INDEX "stock_movements_herd_id_idx" ON "stock_movements"("herd_id");

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_harvest_lot_id_fkey" FOREIGN KEY ("harvest_lot_id") REFERENCES "harvest_lots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_herd_id_fkey" FOREIGN KEY ("herd_id") REFERENCES "herds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Rules that the Prisma schema cannot express
ALTER TABLE "stock_movements"
  DROP CONSTRAINT "stock_movements_reason_of_type",
  ADD CONSTRAINT "stock_movements_reason_of_type"
    CHECK ("reason" = 'COUNT'
      OR ("type" = 'IN' AND "reason" IN ('INITIAL', 'PURCHASE', 'RETURN', 'HARVEST', 'MANURE'))
      OR ("type" = 'OUT' AND "reason" IN ('USE', 'LOSS'))),
  ADD CONSTRAINT "stock_movements_harvest_with_lot"
    CHECK (("reason" = 'HARVEST') = ("harvest_lot_id" IS NOT NULL)
      AND ("harvest_lot_id" IS NULL) = ("harvest_kg" IS NULL)
      AND ("harvest_kg" IS NULL OR "harvest_kg" > 0)),
  ADD CONSTRAINT "stock_movements_manure_with_herd"
    CHECK (("reason" = 'MANURE') = ("herd_id" IS NOT NULL));

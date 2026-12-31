-- AlterTable
ALTER TABLE "herd_movements" ADD COLUMN     "amount" DECIMAL(12,2);

-- CreateTable
CREATE TABLE "animal_lots" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "herd_id" UUID NOT NULL,
    "lot_code" TEXT NOT NULL,
    "type" "production_type" NOT NULL,
    "first_day" DATE NOT NULL,
    "last_day" DATE NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "quality_grade" "quality_grade" NOT NULL,
    "estimated_price_per_unit" DECIMAL(12,3),
    "actual_price_per_unit" DECIMAL(12,3),

    CONSTRAINT "animal_lots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "animal_lots_lot_code_key" ON "animal_lots"("lot_code");

-- CreateIndex
CREATE INDEX "animal_lots_farm_id_last_day_idx" ON "animal_lots"("farm_id", "last_day");

-- CreateIndex
CREATE INDEX "animal_lots_herd_id_idx" ON "animal_lots"("herd_id");

-- AddForeignKey
ALTER TABLE "animal_lots" ADD CONSTRAINT "animal_lots_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animal_lots" ADD CONSTRAINT "animal_lots_herd_id_farm_id_fkey" FOREIGN KEY ("herd_id", "farm_id") REFERENCES "herds"("id", "farm_id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- Rules that the Prisma schema cannot express
ALTER TABLE "herd_movements"
  ADD CONSTRAINT "herd_movements_amount_of_trade"
    CHECK ("amount" IS NULL OR ("amount" >= 0 AND "type" IN ('PURCHASE', 'SALE', 'SLAUGHTER')));

ALTER TABLE "animal_lots"
  ADD CONSTRAINT "animal_lots_code_format" CHECK ("lot_code" ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'),
  ADD CONSTRAINT "animal_lots_days_ordered" CHECK ("first_day" <= "last_day"),
  ADD CONSTRAINT "animal_lots_quantity_positive" CHECK ("quantity" > 0),
  ADD CONSTRAINT "animal_lots_whole_eggs"
    CHECK ("type" <> 'EGG' OR "quantity" = trunc("quantity")),
  ADD CONSTRAINT "animal_lots_prices_not_negative"
    CHECK ("estimated_price_per_unit" >= 0 AND "actual_price_per_unit" >= 0);

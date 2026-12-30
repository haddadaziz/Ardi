-- CreateEnum
CREATE TYPE "building_type" AS ENUM ('COWSHED', 'SHEEPFOLD', 'GOAT_SHED', 'POULTRY_HOUSE', 'OTHER');

-- CreateEnum
CREATE TYPE "species" AS ENUM ('CATTLE', 'CAMEL', 'SHEEP', 'GOAT', 'POULTRY');

-- CreateEnum
CREATE TYPE "herd_tracking" AS ENUM ('INDIVIDUAL', 'BATCH');

-- CreateEnum
CREATE TYPE "animal_sex" AS ENUM ('FEMALE', 'MALE');

-- CreateEnum
CREATE TYPE "herd_movement_type" AS ENUM ('INITIAL', 'BIRTH', 'PURCHASE', 'TRANSFER_IN', 'SALE', 'DEATH', 'SLAUGHTER', 'TRANSFER_OUT');

-- CreateTable
CREATE TABLE "buildings" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "building_type" NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "capacity" INTEGER NOT NULL,

    CONSTRAINT "buildings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "herds" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "building_id" UUID,
    "name" TEXT NOT NULL,
    "species" "species" NOT NULL,
    "tracking" "herd_tracking" NOT NULL,
    "breed" TEXT,
    "origin" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "herds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "animals" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "herd_id" UUID NOT NULL,
    "tag_number" TEXT NOT NULL,
    "national_id" TEXT,
    "name" TEXT,
    "breed" TEXT,
    "sex" "animal_sex" NOT NULL,
    "birth_date" DATE,
    "mother_id" UUID,

    CONSTRAINT "animals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "herd_movements" (
    "id" UUID NOT NULL,
    "herd_id" UUID NOT NULL,
    "animal_id" UUID,
    "type" "herd_movement_type" NOT NULL,
    "date" DATE NOT NULL,
    "quantity" INTEGER NOT NULL,
    "notes" TEXT,
    "transfer_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "herd_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grazings" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "herd_id" UUID NOT NULL,
    "parcel_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE,

    CONSTRAINT "grazings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "buildings_farm_id_idx" ON "buildings"("farm_id");

-- CreateIndex
CREATE UNIQUE INDEX "buildings_id_farm_id_key" ON "buildings"("id", "farm_id");

-- CreateIndex
CREATE INDEX "herds_farm_id_idx" ON "herds"("farm_id");

-- CreateIndex
CREATE INDEX "herds_building_id_idx" ON "herds"("building_id");

-- CreateIndex
CREATE UNIQUE INDEX "herds_id_farm_id_key" ON "herds"("id", "farm_id");

-- CreateIndex
CREATE INDEX "animals_herd_id_idx" ON "animals"("herd_id");

-- CreateIndex
CREATE INDEX "animals_mother_id_idx" ON "animals"("mother_id");

-- CreateIndex
CREATE UNIQUE INDEX "animals_farm_id_tag_number_key" ON "animals"("farm_id", "tag_number");

-- CreateIndex
CREATE INDEX "herd_movements_herd_id_date_idx" ON "herd_movements"("herd_id", "date");

-- CreateIndex
CREATE INDEX "herd_movements_animal_id_idx" ON "herd_movements"("animal_id");

-- CreateIndex
CREATE INDEX "herd_movements_transfer_id_idx" ON "herd_movements"("transfer_id");

-- CreateIndex
CREATE INDEX "grazings_herd_id_start_date_idx" ON "grazings"("herd_id", "start_date");

-- CreateIndex
CREATE INDEX "grazings_parcel_id_idx" ON "grazings"("parcel_id");

-- AddForeignKey
ALTER TABLE "buildings" ADD CONSTRAINT "buildings_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "herds" ADD CONSTRAINT "herds_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "herds" ADD CONSTRAINT "herds_building_id_farm_id_fkey" FOREIGN KEY ("building_id", "farm_id") REFERENCES "buildings"("id", "farm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animals" ADD CONSTRAINT "animals_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animals" ADD CONSTRAINT "animals_herd_id_farm_id_fkey" FOREIGN KEY ("herd_id", "farm_id") REFERENCES "herds"("id", "farm_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animals" ADD CONSTRAINT "animals_mother_id_fkey" FOREIGN KEY ("mother_id") REFERENCES "animals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "herd_movements" ADD CONSTRAINT "herd_movements_herd_id_fkey" FOREIGN KEY ("herd_id") REFERENCES "herds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "herd_movements" ADD CONSTRAINT "herd_movements_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grazings" ADD CONSTRAINT "grazings_herd_id_farm_id_fkey" FOREIGN KEY ("herd_id", "farm_id") REFERENCES "herds"("id", "farm_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grazings" ADD CONSTRAINT "grazings_parcel_id_farm_id_fkey" FOREIGN KEY ("parcel_id", "farm_id") REFERENCES "parcels"("id", "farm_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Rules that the Prisma schema cannot express
ALTER TABLE "buildings"
  ADD CONSTRAINT "buildings_position" CHECK ("longitude" BETWEEN -180 AND 180 AND "latitude" BETWEEN -85 AND 85),
  ADD CONSTRAINT "buildings_capacity_positive" CHECK ("capacity" > 0);

ALTER TABLE "herds"
  ADD CONSTRAINT "herds_tracking_of_species"
    CHECK (("species" NOT IN ('CATTLE', 'CAMEL') OR "tracking" = 'INDIVIDUAL')
      AND ("species" <> 'POULTRY' OR "tracking" = 'BATCH'));

ALTER TABLE "animals"
  ADD CONSTRAINT "animals_tag_normalized" CHECK ("tag_number" = upper(btrim("tag_number")) AND "tag_number" <> ''),
  ADD CONSTRAINT "animals_not_its_own_mother" CHECK ("mother_id" <> "id");

ALTER TABLE "herd_movements"
  ADD CONSTRAINT "herd_movements_quantity" CHECK ("quantity" > 0 AND ("animal_id" IS NULL OR "quantity" = 1)),
  ADD CONSTRAINT "herd_movements_transfer"
    CHECK (("type" IN ('TRANSFER_IN', 'TRANSFER_OUT')) = ("transfer_id" IS NOT NULL));

ALTER TABLE "grazings"
  ADD CONSTRAINT "grazings_dates_ordered" CHECK ("end_date" >= "start_date");

CREATE UNIQUE INDEX "grazings_one_open_per_herd" ON "grazings" ("herd_id") WHERE "end_date" IS NULL;

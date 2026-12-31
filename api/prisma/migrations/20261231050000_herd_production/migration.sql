-- CreateEnum
CREATE TYPE "breeding_type" AS ENUM ('MATING', 'INSEMINATION');

-- CreateEnum
CREATE TYPE "breeding_outcome" AS ENUM ('BIRTH', 'FAILED');

-- CreateEnum
CREATE TYPE "production_type" AS ENUM ('MILK', 'EGG');

-- AlterTable
ALTER TABLE "herd_movements" ADD COLUMN     "breeding_id" UUID;

-- CreateTable
CREATE TABLE "ration_lines" (
    "herd_id" UUID NOT NULL,
    "input_item_id" UUID NOT NULL,
    "quantity_per_day" DECIMAL(12,3) NOT NULL,

    CONSTRAINT "ration_lines_pkey" PRIMARY KEY ("herd_id","input_item_id")
);

-- CreateTable
CREATE TABLE "breedings" (
    "id" UUID NOT NULL,
    "herd_id" UUID NOT NULL,
    "animal_id" UUID,
    "type" "breeding_type" NOT NULL,
    "date" DATE NOT NULL,
    "females" INTEGER NOT NULL DEFAULT 1,
    "sire" TEXT,
    "notes" TEXT,
    "outcome" "breeding_outcome",
    "closed_on" DATE,

    CONSTRAINT "breedings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "productions" (
    "id" UUID NOT NULL,
    "herd_id" UUID NOT NULL,
    "animal_id" UUID,
    "type" "production_type" NOT NULL,
    "date" DATE NOT NULL,
    "quantity" DECIMAL(10,2) NOT NULL,
    "animal_count" INTEGER,
    "broken_eggs" INTEGER,

    CONSTRAINT "productions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weighings" (
    "id" UUID NOT NULL,
    "herd_id" UUID NOT NULL,
    "animal_id" UUID,
    "date" DATE NOT NULL,
    "weight_kg" DECIMAL(8,3) NOT NULL,
    "animal_count" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "weighings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ration_lines_input_item_id_idx" ON "ration_lines"("input_item_id");

-- CreateIndex
CREATE INDEX "breedings_herd_id_date_idx" ON "breedings"("herd_id", "date");

-- CreateIndex
CREATE INDEX "breedings_animal_id_idx" ON "breedings"("animal_id");

-- CreateIndex
CREATE INDEX "productions_herd_id_date_idx" ON "productions"("herd_id", "date");

-- CreateIndex
CREATE INDEX "productions_animal_id_idx" ON "productions"("animal_id");

-- CreateIndex
CREATE INDEX "weighings_herd_id_date_idx" ON "weighings"("herd_id", "date");

-- CreateIndex
CREATE INDEX "weighings_animal_id_idx" ON "weighings"("animal_id");

-- CreateIndex
CREATE INDEX "herd_movements_breeding_id_idx" ON "herd_movements"("breeding_id");

-- AddForeignKey
ALTER TABLE "herd_movements" ADD CONSTRAINT "herd_movements_breeding_id_fkey" FOREIGN KEY ("breeding_id") REFERENCES "breedings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ration_lines" ADD CONSTRAINT "ration_lines_herd_id_fkey" FOREIGN KEY ("herd_id") REFERENCES "herds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ration_lines" ADD CONSTRAINT "ration_lines_input_item_id_fkey" FOREIGN KEY ("input_item_id") REFERENCES "input_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "breedings" ADD CONSTRAINT "breedings_herd_id_fkey" FOREIGN KEY ("herd_id") REFERENCES "herds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "breedings" ADD CONSTRAINT "breedings_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "productions" ADD CONSTRAINT "productions_herd_id_fkey" FOREIGN KEY ("herd_id") REFERENCES "herds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "productions" ADD CONSTRAINT "productions_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weighings" ADD CONSTRAINT "weighings_herd_id_fkey" FOREIGN KEY ("herd_id") REFERENCES "herds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weighings" ADD CONSTRAINT "weighings_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Rules that the Prisma schema cannot express
ALTER TABLE "tasks"
  DROP CONSTRAINT "tasks_duration_of_treatment",
  ADD CONSTRAINT "tasks_duration_of_treatment"
    CHECK (CASE "type"
      WHEN 'VET_TREATMENT' THEN "duration_days" IS NOT NULL
      WHEN 'FEEDING' THEN TRUE
      ELSE "duration_days" IS NULL END);

ALTER TABLE "ration_lines"
  ADD CONSTRAINT "ration_lines_quantity_positive" CHECK ("quantity_per_day" > 0);

ALTER TABLE "breedings"
  ADD CONSTRAINT "breedings_females_positive" CHECK ("females" > 0),
  ADD CONSTRAINT "breedings_one_mother" CHECK ("animal_id" IS NULL OR "females" = 1),
  ADD CONSTRAINT "breedings_closed_with_outcome"
    CHECK (("closed_on" IS NULL) = ("outcome" IS NULL)),
  ADD CONSTRAINT "breedings_dates_ordered" CHECK ("closed_on" >= "date");
-- A female waits for one birth at a time.
CREATE UNIQUE INDEX "breedings_one_open_per_mother" ON "breedings"("animal_id")
  WHERE "closed_on" IS NULL;

ALTER TABLE "herd_movements"
  ADD CONSTRAINT "herd_movements_breeding_of_birth"
    CHECK ("breeding_id" IS NULL OR "type" = 'BIRTH');

ALTER TABLE "productions"
  ADD CONSTRAINT "productions_quantity_not_negative" CHECK ("quantity" >= 0),
  ADD CONSTRAINT "productions_fields_of_type"
    CHECK (CASE "type"
      WHEN 'MILK' THEN "broken_eggs" IS NULL
        AND ("animal_count" IS NULL) = ("animal_id" IS NOT NULL)
      ELSE "broken_eggs" IS NOT NULL AND "animal_id" IS NULL AND "animal_count" IS NULL
        AND "quantity" = trunc("quantity") END),
  ADD CONSTRAINT "productions_animals_positive" CHECK ("animal_count" > 0),
  ADD CONSTRAINT "productions_broken_eggs_possible"
    CHECK ("broken_eggs" >= 0 AND "broken_eggs" <= "quantity");
CREATE UNIQUE INDEX "productions_one_per_herd_and_day" ON "productions"("herd_id", "date")
  WHERE "animal_id" IS NULL;
CREATE UNIQUE INDEX "productions_one_per_animal_and_day" ON "productions"("animal_id", "date");

ALTER TABLE "weighings"
  ADD CONSTRAINT "weighings_weight_positive" CHECK ("weight_kg" > 0),
  ADD CONSTRAINT "weighings_animals_positive" CHECK ("animal_count" > 0),
  ADD CONSTRAINT "weighings_one_animal" CHECK ("animal_id" IS NULL OR "animal_count" = 1);
CREATE UNIQUE INDEX "weighings_one_per_herd_and_day" ON "weighings"("herd_id", "date")
  WHERE "animal_id" IS NULL;
CREATE UNIQUE INDEX "weighings_one_per_animal_and_day" ON "weighings"("animal_id", "date");

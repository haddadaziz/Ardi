-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "dosage" TEXT,
ADD COLUMN     "duration_days" INTEGER,
ADD COLUMN     "egg_days" INTEGER,
ADD COLUMN     "egg_end_date" DATE,
ADD COLUMN     "meat_days" INTEGER,
ADD COLUMN     "meat_end_date" DATE,
ADD COLUMN     "milk_days" INTEGER,
ADD COLUMN     "milk_end_date" DATE,
ADD COLUMN     "reminder_of_id" UUID;

-- CreateTable
CREATE TABLE "animal_diseases" (
    "id" UUID NOT NULL,
    "herd_id" UUID NOT NULL,
    "animal_id" UUID,
    "reported_by_id" UUID,
    "name" TEXT NOT NULL,
    "severity" "severity_level" NOT NULL,
    "observed_on" DATE NOT NULL,
    "resolved_on" DATE,
    "notes" TEXT,

    CONSTRAINT "animal_diseases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_animals" (
    "task_id" UUID NOT NULL,
    "animal_id" UUID NOT NULL,

    CONSTRAINT "task_animals_pkey" PRIMARY KEY ("task_id","animal_id")
);

-- CreateIndex
CREATE INDEX "animal_diseases_herd_id_observed_on_idx" ON "animal_diseases"("herd_id", "observed_on");

-- CreateIndex
CREATE INDEX "animal_diseases_animal_id_idx" ON "animal_diseases"("animal_id");

-- CreateIndex
CREATE INDEX "animal_diseases_reported_by_id_idx" ON "animal_diseases"("reported_by_id");

-- CreateIndex
CREATE INDEX "task_animals_animal_id_idx" ON "task_animals"("animal_id");

-- CreateIndex
CREATE INDEX "tasks_reminder_of_id_idx" ON "tasks"("reminder_of_id");

-- AddForeignKey
ALTER TABLE "animal_diseases" ADD CONSTRAINT "animal_diseases_herd_id_fkey" FOREIGN KEY ("herd_id") REFERENCES "herds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animal_diseases" ADD CONSTRAINT "animal_diseases_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animal_diseases" ADD CONSTRAINT "animal_diseases_reported_by_id_fkey" FOREIGN KEY ("reported_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_reminder_of_id_fkey" FOREIGN KEY ("reminder_of_id") REFERENCES "tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_animals" ADD CONSTRAINT "task_animals_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_animals" ADD CONSTRAINT "task_animals_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Rules that the Prisma schema cannot express
ALTER TABLE "tasks"
  DROP CONSTRAINT "tasks_type_of_target",
  ADD CONSTRAINT "tasks_type_of_target"
    CHECK ("type" = 'OTHER' OR ("herd_id" IS NOT NULL)
      = ("type" IN ('FEEDING', 'CLEANING', 'VACCINATION', 'VET_TREATMENT', 'VET_VISIT'))),
  ADD CONSTRAINT "tasks_duration_positive" CHECK ("duration_days" > 0),
  ADD CONSTRAINT "tasks_duration_of_treatment"
    CHECK (("duration_days" IS NOT NULL) = ("type" = 'VET_TREATMENT')),
  ADD CONSTRAINT "tasks_withdrawal_not_negative"
    CHECK ("meat_days" >= 0 AND "milk_days" >= 0 AND "egg_days" >= 0),
  -- Meat for every animal, then milk or eggs.
  ADD CONSTRAINT "tasks_withdrawal_of_care"
    CHECK (CASE WHEN "type" IN ('VACCINATION', 'VET_TREATMENT')
      THEN "meat_days" IS NOT NULL AND num_nonnulls("milk_days", "egg_days") = 1
      ELSE num_nonnulls("meat_days", "milk_days", "egg_days") = 0 END),
  -- So that the sale block cannot be skipped.
  ADD CONSTRAINT "tasks_withdrawal_end_once_done"
    CHECK ("status" <> 'COMPLETED'
      OR ("meat_end_date" IS NOT NULL) = ("meat_days" IS NOT NULL)
        AND ("milk_end_date" IS NOT NULL) = ("milk_days" IS NOT NULL)
        AND ("egg_end_date" IS NOT NULL) = ("egg_days" IS NOT NULL));

ALTER TABLE "animal_diseases"
  ADD CONSTRAINT "animal_diseases_dates_ordered" CHECK ("resolved_on" >= "observed_on");

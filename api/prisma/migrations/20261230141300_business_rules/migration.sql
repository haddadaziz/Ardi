-- Rules of the requirements that the Prisma schema cannot express.
-- Prisma ignores them when it compares the schema with the database.

-- Accounts: normalized e-mails, and no farm for a platform administrator
ALTER TABLE "users"
  ADD CONSTRAINT "users_email_normalized" CHECK ("email" = lower(btrim("email")) AND "email" <> ''),
  ADD CONSTRAINT "users_admin_without_farm" CHECK ("role" <> 'ADMIN' OR "farm_id" IS NULL);

ALTER TABLE "invitations"
  ADD CONSTRAINT "invitations_email_normalized" CHECK ("email" = lower(btrim("email")) AND "email" <> '');

CREATE UNIQUE INDEX "invitations_one_pending_per_email"
  ON "invitations" ("farm_id", "email") WHERE "status" = 'PENDING';

-- Parcels, crops and soil
ALTER TABLE "parcels"
  ADD CONSTRAINT "parcels_area_positive" CHECK ("area_hectares" > 0);

ALTER TABLE "crops"
  ADD CONSTRAINT "crops_ph_range" CHECK ("ph_min" >= 0 AND "ph_min" <= "ph_max" AND "ph_max" <= 14),
  ADD CONSTRAINT "crops_needs_not_negative"
    CHECK ("need_n" >= 0 AND "need_p" >= 0 AND "need_k" >= 0 AND "max_salinity_ec" >= 0);

ALTER TABLE "crop_rotations"
  ADD CONSTRAINT "crop_rotations_dates_ordered" CHECK ("end_date" >= "sowing_date");

CREATE UNIQUE INDEX "crop_rotations_one_active_per_parcel"
  ON "crop_rotations" ("parcel_id") WHERE "end_date" IS NULL;

ALTER TABLE "soil_analyses"
  ADD CONSTRAINT "soil_analyses_ph_range" CHECK ("ph" BETWEEN 0 AND 14),
  ADD CONSTRAINT "soil_analyses_values_not_negative"
    CHECK ("nitrogen_n" >= 0 AND "phosphorus_p" >= 0 AND "potassium_k" >= 0
      AND "organic_matter" >= 0 AND "salinity_ec" >= 0);

-- Tasks: pre-harvest interval (DAR), labor and water
ALTER TABLE "tasks"
  ADD CONSTRAINT "tasks_dar_not_negative" CHECK ("dar_days" >= 0),
  ADD CONSTRAINT "tasks_dar_required_for_treatment"
    CHECK ("type" <> 'PHYTO_TREATMENT' OR "dar_days" IS NOT NULL),
  ADD CONSTRAINT "tasks_dar_end_date_once_treated"
    CHECK ("type" <> 'PHYTO_TREATMENT' OR "status" <> 'COMPLETED' OR "dar_end_date" IS NOT NULL),
  ADD CONSTRAINT "tasks_completed_at_once_completed"
    CHECK ("status" <> 'COMPLETED' OR "completed_at" IS NOT NULL),
  ADD CONSTRAINT "tasks_labor_not_negative" CHECK ("labor_quantity" >= 0 AND "labor_unit_cost" >= 0),
  ADD CONSTRAINT "tasks_labor_complete"
    CHECK ("labor_quantity" IS NULL OR ("labor_unit" IS NOT NULL AND "labor_unit_cost" IS NOT NULL)),
  ADD CONSTRAINT "tasks_water_not_negative" CHECK ("water_volume_m3" >= 0);

ALTER TABLE "task_inputs"
  ADD CONSTRAINT "task_inputs_quantity_positive" CHECK ("quantity" > 0),
  ADD CONSTRAINT "task_inputs_dose_positive" CHECK ("dose_per_hectare" > 0);

-- Stock
ALTER TABLE "input_items"
  ADD CONSTRAINT "input_items_stock_not_negative" CHECK ("quantity_in_stock" >= 0),
  ADD CONSTRAINT "input_items_unit_cost_not_negative" CHECK ("unit_cost" >= 0),
  ADD CONSTRAINT "input_items_threshold_not_negative" CHECK ("low_stock_threshold" >= 0);

ALTER TABLE "stock_movements"
  ADD CONSTRAINT "stock_movements_quantity_positive" CHECK ("quantity" > 0),
  ADD CONSTRAINT "stock_movements_costs_not_negative" CHECK ("unit_cost" >= 0 AND "total_cost" >= 0);

-- Harvests
ALTER TABLE "harvest_lots"
  ADD CONSTRAINT "harvest_lots_quantity_positive" CHECK ("quantity_kg" > 0),
  ADD CONSTRAINT "harvest_lots_prices_not_negative"
    CHECK ("estimated_price_per_kg" >= 0 AND "actual_price_per_kg" >= 0);

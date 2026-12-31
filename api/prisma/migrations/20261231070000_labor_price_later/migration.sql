-- A technician writes the hours without their price: the manager gives it afterwards.
ALTER TABLE "tasks"
  DROP CONSTRAINT "tasks_labor_complete",
  ADD CONSTRAINT "tasks_labor_complete"
    CHECK ("labor_quantity" IS NULL OR "labor_unit" IS NOT NULL);

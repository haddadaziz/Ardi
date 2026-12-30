-- Outline of the whole farm, drawn by its manager. The farms created before have none.
ALTER TABLE "farms"
  ADD COLUMN "outline_geojson" JSONB,
  ADD COLUMN "area_hectares" DOUBLE PRECISION,
  ADD CONSTRAINT "farms_outline_with_area"
    CHECK (("outline_geojson" IS NULL) = ("area_hectares" IS NULL)),
  ADD CONSTRAINT "farms_area_positive" CHECK ("area_hectares" > 0);

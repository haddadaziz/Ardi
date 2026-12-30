-- How the laboratory measured the salinity: the two methods give very different numbers.
CREATE TYPE "salinity_method" AS ENUM ('SATURATED_PASTE', 'EXTRACT_1_5');

-- The advice depends on the crop in place, so it is worked out on each read and never
-- stored. No route has ever written in this table.
ALTER TABLE "soil_analyses"
  DROP COLUMN "recommendations",
  ADD COLUMN "salinity_method" "salinity_method" NOT NULL;

-- One analysis a day per parcel, so that the latest is always a single one.
DROP INDEX "soil_analyses_parcel_id_analysis_date_idx";
CREATE UNIQUE INDEX "soil_analyses_parcel_id_analysis_date_key"
  ON "soil_analyses"("parcel_id", "analysis_date");

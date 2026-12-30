-- What the rotation advice needs to know about each crop.
ALTER TABLE "crops"
  ADD COLUMN "is_perennial" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "grows_rainfed" BOOLEAN NOT NULL DEFAULT false;

-- An orchard stays in place for years: it is not a crop that comes back.
UPDATE "crops" SET "is_perennial" = true
  WHERE "code" IN ('OLIVE', 'CITRUS', 'ALMOND', 'GRAPEVINE', 'DATE_PALM');

-- Crops usually grown with the rain alone (bour). To be checked with an agronomist.
UPDATE "crops" SET "grows_rainfed" = true
  WHERE "code" IN ('SOFT_WHEAT', 'DURUM_WHEAT', 'BARLEY', 'FABA_BEAN', 'CHICKPEA', 'LENTIL',
    'OLIVE', 'ALMOND', 'GRAPEVINE');

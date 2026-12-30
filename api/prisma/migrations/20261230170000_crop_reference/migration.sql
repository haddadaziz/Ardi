-- Crops that a parcel can grow, the same for every farm.
ALTER TABLE "crops" ADD COLUMN "code" TEXT NOT NULL;
CREATE UNIQUE INDEX "crops_code_key" ON "crops"("code");

-- Common orders of magnitude, for the advice on soil analyses: suitable pH, needs in
-- kg of N, P2O5 and K2O per hectare, and tolerated salinity (ECe, dS/m).
-- To be checked with an agronomist before real advice relies on them.
INSERT INTO "crops"
  ("id", "code", "name", "family", "ph_min", "ph_max", "need_n", "need_p", "need_k", "max_salinity_ec")
VALUES
  (gen_random_uuid(), 'SOFT_WHEAT',  'Blé tendre',        'Poaceae',        6.0, 7.5, 150, 60,  60, 6.0),
  (gen_random_uuid(), 'DURUM_WHEAT', 'Blé dur',           'Poaceae',        6.0, 7.8, 150, 60,  60, 5.9),
  (gen_random_uuid(), 'BARLEY',      'Orge',              'Poaceae',        6.0, 8.0,  90, 45,  45, 8.0),
  (gen_random_uuid(), 'CORN',        'Maïs',              'Poaceae',        5.8, 7.5, 200, 80, 150, 1.7),
  (gen_random_uuid(), 'ALFALFA',     'Luzerne',           'Fabaceae',       6.5, 8.0,  30, 80, 200, 2.0),
  (gen_random_uuid(), 'FABA_BEAN',   'Fève',              'Fabaceae',       6.0, 7.8,  30, 60,  80, 1.6),
  (gen_random_uuid(), 'CHICKPEA',    'Pois chiche',       'Fabaceae',       6.0, 8.0,  20, 50,  40, 1.5),
  (gen_random_uuid(), 'LENTIL',      'Lentille',          'Fabaceae',       6.0, 8.0,  20, 50,  40, 1.5),
  (gen_random_uuid(), 'TOMATO',      'Tomate',            'Solanaceae',     6.0, 7.0, 180, 80, 280, 2.5),
  (gen_random_uuid(), 'PEPPER',      'Poivron',           'Solanaceae',     6.0, 7.0, 160, 70, 220, 1.5),
  (gen_random_uuid(), 'POTATO',      'Pomme de terre',    'Solanaceae',     5.2, 6.8, 160, 80, 250, 1.7),
  (gen_random_uuid(), 'ONION',       'Oignon',            'Amaryllidaceae', 6.0, 7.0, 130, 60, 150, 1.2),
  (gen_random_uuid(), 'MELON',       'Melon',             'Cucurbitaceae',  6.0, 7.5, 120, 60, 180, 2.2),
  (gen_random_uuid(), 'SUGAR_BEET',  'Betterave à sucre', 'Amaranthaceae',  6.5, 8.0, 160, 80, 220, 7.0),
  (gen_random_uuid(), 'STRAWBERRY',  'Fraisier',          'Rosaceae',       5.5, 6.5, 150, 60, 200, 1.0),
  (gen_random_uuid(), 'OLIVE',       'Olivier',           'Oleaceae',       6.5, 8.5, 100, 40, 120, 2.7),
  (gen_random_uuid(), 'CITRUS',      'Agrumes',           'Rutaceae',       5.5, 7.5, 180, 60, 150, 1.7),
  (gen_random_uuid(), 'ALMOND',      'Amandier',          'Rosaceae',       6.0, 8.0, 130, 50, 150, 1.5),
  (gen_random_uuid(), 'GRAPEVINE',   'Vigne',             'Vitaceae',       6.0, 7.8,  80, 40, 120, 1.5),
  (gen_random_uuid(), 'DATE_PALM',   'Palmier dattier',   'Arecaceae',      6.5, 8.5, 120, 50, 150, 4.0);

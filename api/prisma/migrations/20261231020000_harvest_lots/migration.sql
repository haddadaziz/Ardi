-- A technician declares a lot without its price, which only the manager knows. The address
-- of the QR code comes with the public page of the lot.
ALTER TABLE "harvest_lots"
  ALTER COLUMN "estimated_price_per_kg" DROP NOT NULL,
  ALTER COLUMN "qr_code_url" DROP NOT NULL,
  ADD CONSTRAINT "harvest_lots_code_format" CHECK ("lot_code" ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$');

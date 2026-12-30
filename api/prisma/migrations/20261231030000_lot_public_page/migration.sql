-- Always empty until now. The address in a QR code is made from the code of the lot and the
-- address of the website, which can change.
ALTER TABLE "harvest_lots" DROP COLUMN "qr_code_url";

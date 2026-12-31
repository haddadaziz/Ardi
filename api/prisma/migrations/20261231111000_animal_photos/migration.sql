-- CreateTable
CREATE TABLE "animal_photos" (
    "animal_id" UUID NOT NULL,
    "content" BYTEA NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "animal_photos_pkey" PRIMARY KEY ("animal_id")
);

-- AddForeignKey
ALTER TABLE "animal_photos" ADD CONSTRAINT "animal_photos_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Rules that the Prisma schema cannot express
ALTER TABLE "animal_photos"
  ADD CONSTRAINT "animal_photos_light" CHECK (octet_length("content") BETWEEN 1 AND 1048576);

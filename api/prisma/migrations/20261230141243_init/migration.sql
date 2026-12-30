-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('ADMIN', 'MANAGER', 'TECHNICIAN');

-- CreateEnum
CREATE TYPE "farm_type" AS ENUM ('INDIVIDUAL', 'COOPERATIVE');

-- CreateEnum
CREATE TYPE "invitation_status" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "irrigation_type" AS ENUM ('DRIP', 'SPRINKLER', 'GRAVITY', 'RAINFED');

-- CreateEnum
CREATE TYPE "weather_alert_type" AS ENUM ('RAIN', 'HEATWAVE', 'LATE_FROST', 'STRONG_WIND');

-- CreateEnum
CREATE TYPE "severity_level" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "task_type" AS ENUM ('SOWING', 'FERTILIZATION', 'IRRIGATION', 'PHYTO_TREATMENT', 'WEEDING', 'HARVEST');

-- CreateEnum
CREATE TYPE "task_status" AS ENUM ('TODO', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "labor_unit" AS ENUM ('HOUR', 'DAY');

-- CreateEnum
CREATE TYPE "input_category" AS ENUM ('SEED', 'FERTILIZER', 'PHYTO', 'OTHER');

-- CreateEnum
CREATE TYPE "input_unit" AS ENUM ('KG', 'LITER', 'BAG', 'UNIT');

-- CreateEnum
CREATE TYPE "movement_type" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "quality_grade" AS ENUM ('A', 'B', 'C');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "user_role" NOT NULL,
    "farm_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farms" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "description" TEXT,
    "type" "farm_type" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "farms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "inviter_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "status" "invitation_status" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMPTZ(3),

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parcels" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "polygon_geojson" JSONB NOT NULL,
    "area_hectares" DOUBLE PRECISION NOT NULL,
    "soil_type" TEXT NOT NULL,
    "irrigation_system" "irrigation_type" NOT NULL,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "parcels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crops" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "ph_min" DOUBLE PRECISION NOT NULL,
    "ph_max" DOUBLE PRECISION NOT NULL,
    "need_n" DOUBLE PRECISION NOT NULL,
    "need_p" DOUBLE PRECISION NOT NULL,
    "need_k" DOUBLE PRECISION NOT NULL,
    "max_salinity_ec" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "crops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crop_rotations" (
    "id" UUID NOT NULL,
    "parcel_id" UUID NOT NULL,
    "crop_id" UUID NOT NULL,
    "season" TEXT NOT NULL,
    "sowing_date" DATE NOT NULL,
    "end_date" DATE,

    CONSTRAINT "crop_rotations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "soil_analyses" (
    "id" UUID NOT NULL,
    "parcel_id" UUID NOT NULL,
    "analysis_date" DATE NOT NULL,
    "ph" DOUBLE PRECISION NOT NULL,
    "nitrogen_n" DOUBLE PRECISION NOT NULL,
    "phosphorus_p" DOUBLE PRECISION NOT NULL,
    "potassium_k" DOUBLE PRECISION NOT NULL,
    "organic_matter" DOUBLE PRECISION NOT NULL,
    "salinity_ec" DOUBLE PRECISION NOT NULL,
    "recommendations" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "soil_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weather_alerts" (
    "id" UUID NOT NULL,
    "parcel_id" UUID NOT NULL,
    "alert_type" "weather_alert_type" NOT NULL,
    "severity" "severity_level" NOT NULL,
    "forecast_date" DATE NOT NULL,
    "recommendation" TEXT NOT NULL,

    CONSTRAINT "weather_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tasks" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "parcel_id" UUID NOT NULL,
    "crop_rotation_id" UUID,
    "assigned_to_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "type" "task_type" NOT NULL,
    "status" "task_status" NOT NULL DEFAULT 'TODO',
    "scheduled_date" DATE NOT NULL,
    "completed_at" TIMESTAMPTZ(3),
    "notes" TEXT,
    "labor_quantity" DECIMAL(10,2),
    "labor_unit" "labor_unit",
    "labor_unit_cost" DECIMAL(12,2),
    "water_volume_m3" DECIMAL(12,3),
    "dar_days" INTEGER,
    "dar_end_date" DATE,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_inputs" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "input_item_id" UUID NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "dose_per_hectare" DECIMAL(12,3),

    CONSTRAINT "task_inputs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "input_items" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category" "input_category" NOT NULL,
    "unit" "input_unit" NOT NULL,
    "quantity_in_stock" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "unit_cost" DECIMAL(12,2) NOT NULL,
    "low_stock_threshold" DECIMAL(12,3) NOT NULL DEFAULT 0,

    CONSTRAINT "input_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_movements" (
    "id" UUID NOT NULL,
    "input_item_id" UUID NOT NULL,
    "task_id" UUID,
    "type" "movement_type" NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_cost" DECIMAL(12,2) NOT NULL,
    "total_cost" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "harvest_lots" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "parcel_id" UUID NOT NULL,
    "crop_rotation_id" UUID NOT NULL,
    "lot_code" TEXT NOT NULL,
    "harvest_date" DATE NOT NULL,
    "quantity_kg" DECIMAL(12,3) NOT NULL,
    "quality_grade" "quality_grade" NOT NULL,
    "estimated_price_per_kg" DECIMAL(12,2) NOT NULL,
    "actual_price_per_kg" DECIMAL(12,2),
    "qr_code_url" TEXT NOT NULL,

    CONSTRAINT "harvest_lots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_farm_id_idx" ON "users"("farm_id");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "farms_owner_id_key" ON "farms"("owner_id");

-- CreateIndex
CREATE INDEX "invitations_farm_id_idx" ON "invitations"("farm_id");

-- CreateIndex
CREATE INDEX "invitations_inviter_id_idx" ON "invitations"("inviter_id");

-- CreateIndex
CREATE INDEX "invitations_email_idx" ON "invitations"("email");

-- CreateIndex
CREATE INDEX "parcels_farm_id_idx" ON "parcels"("farm_id");

-- CreateIndex
CREATE UNIQUE INDEX "parcels_id_farm_id_key" ON "parcels"("id", "farm_id");

-- CreateIndex
CREATE UNIQUE INDEX "crops_name_key" ON "crops"("name");

-- CreateIndex
CREATE INDEX "crop_rotations_parcel_id_sowing_date_idx" ON "crop_rotations"("parcel_id", "sowing_date");

-- CreateIndex
CREATE INDEX "crop_rotations_crop_id_idx" ON "crop_rotations"("crop_id");

-- CreateIndex
CREATE UNIQUE INDEX "crop_rotations_id_parcel_id_key" ON "crop_rotations"("id", "parcel_id");

-- CreateIndex
CREATE INDEX "soil_analyses_parcel_id_analysis_date_idx" ON "soil_analyses"("parcel_id", "analysis_date");

-- CreateIndex
CREATE UNIQUE INDEX "weather_alerts_parcel_id_alert_type_forecast_date_key" ON "weather_alerts"("parcel_id", "alert_type", "forecast_date");

-- CreateIndex
CREATE INDEX "tasks_farm_id_scheduled_date_idx" ON "tasks"("farm_id", "scheduled_date");

-- CreateIndex
CREATE INDEX "tasks_parcel_id_dar_end_date_idx" ON "tasks"("parcel_id", "dar_end_date");

-- CreateIndex
CREATE INDEX "tasks_crop_rotation_id_idx" ON "tasks"("crop_rotation_id");

-- CreateIndex
CREATE INDEX "tasks_assigned_to_id_idx" ON "tasks"("assigned_to_id");

-- CreateIndex
CREATE INDEX "task_inputs_task_id_idx" ON "task_inputs"("task_id");

-- CreateIndex
CREATE INDEX "task_inputs_input_item_id_idx" ON "task_inputs"("input_item_id");

-- CreateIndex
CREATE INDEX "input_items_farm_id_idx" ON "input_items"("farm_id");

-- CreateIndex
CREATE INDEX "stock_movements_input_item_id_created_at_idx" ON "stock_movements"("input_item_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_movements_task_id_idx" ON "stock_movements"("task_id");

-- CreateIndex
CREATE UNIQUE INDEX "harvest_lots_lot_code_key" ON "harvest_lots"("lot_code");

-- CreateIndex
CREATE INDEX "harvest_lots_farm_id_harvest_date_idx" ON "harvest_lots"("farm_id", "harvest_date");

-- CreateIndex
CREATE INDEX "harvest_lots_parcel_id_idx" ON "harvest_lots"("parcel_id");

-- CreateIndex
CREATE INDEX "harvest_lots_crop_rotation_id_idx" ON "harvest_lots"("crop_rotation_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farms" ADD CONSTRAINT "farms_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_inviter_id_fkey" FOREIGN KEY ("inviter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parcels" ADD CONSTRAINT "parcels_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crop_rotations" ADD CONSTRAINT "crop_rotations_parcel_id_fkey" FOREIGN KEY ("parcel_id") REFERENCES "parcels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crop_rotations" ADD CONSTRAINT "crop_rotations_crop_id_fkey" FOREIGN KEY ("crop_id") REFERENCES "crops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "soil_analyses" ADD CONSTRAINT "soil_analyses_parcel_id_fkey" FOREIGN KEY ("parcel_id") REFERENCES "parcels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weather_alerts" ADD CONSTRAINT "weather_alerts_parcel_id_fkey" FOREIGN KEY ("parcel_id") REFERENCES "parcels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_parcel_id_farm_id_fkey" FOREIGN KEY ("parcel_id", "farm_id") REFERENCES "parcels"("id", "farm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_crop_rotation_id_parcel_id_fkey" FOREIGN KEY ("crop_rotation_id", "parcel_id") REFERENCES "crop_rotations"("id", "parcel_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_inputs" ADD CONSTRAINT "task_inputs_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_inputs" ADD CONSTRAINT "task_inputs_input_item_id_fkey" FOREIGN KEY ("input_item_id") REFERENCES "input_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "input_items" ADD CONSTRAINT "input_items_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_input_item_id_fkey" FOREIGN KEY ("input_item_id") REFERENCES "input_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "harvest_lots" ADD CONSTRAINT "harvest_lots_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "harvest_lots" ADD CONSTRAINT "harvest_lots_parcel_id_farm_id_fkey" FOREIGN KEY ("parcel_id", "farm_id") REFERENCES "parcels"("id", "farm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "harvest_lots" ADD CONSTRAINT "harvest_lots_crop_rotation_id_parcel_id_fkey" FOREIGN KEY ("crop_rotation_id", "parcel_id") REFERENCES "crop_rotations"("id", "parcel_id") ON DELETE RESTRICT ON UPDATE CASCADE;

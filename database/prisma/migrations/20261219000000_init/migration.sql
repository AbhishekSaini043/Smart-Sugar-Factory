-- Smart Sugar Factory Management System - Initial Prisma Migration
-- Matches database/prisma/schema.prisma

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE "RoleName" AS ENUM ('SUPER_ADMIN', 'FACTORY_ADMIN', 'EMPLOYEE', 'ACCOUNTS_MANAGER', 'DATA_ENTRY_OPERATOR');
CREATE TYPE "FarmerStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');
CREATE TYPE "SeasonStatus" AS ENUM ('UPCOMING', 'ACTIVE', 'CLOSED');
CREATE TYPE "LandStatus" AS ENUM ('ACTIVE', 'FALLOW', 'HARVESTED');
CREATE TYPE "QualityGrade" AS ENUM ('A', 'B', 'C');
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PARTIAL', 'PAID', 'OVERDUE');
CREATE TYPE "PaymentTransactionType" AS ENUM ('ADVANCE', 'INSTALLMENT', 'FINAL_SETTLEMENT', 'ADJUSTMENT');
CREATE TYPE "PaymentMode" AS ENUM ('NEFT', 'RTGS', 'IMPS', 'UPI', 'CHEQUE', 'CASH');
CREATE TYPE "ActorType" AS ENUM ('USER', 'AI_AGENT', 'SYSTEM');
CREATE TYPE "ConfirmationStatus" AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'EXECUTED', 'FAILED');

CREATE TABLE "roles" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" "RoleName" NOT NULL,
  "display_name" VARCHAR(80) NOT NULL,
  "description" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

CREATE TABLE "permissions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(80) NOT NULL,
  "module" VARCHAR(50) NOT NULL,
  "action" VARCHAR(40) NOT NULL,
  "description" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");
CREATE INDEX "permissions_module_idx" ON "permissions"("module");

CREATE TABLE "role_permissions" (
  "role_id" UUID NOT NULL,
  "permission_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id", "permission_id"),
  CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "users" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "employee_code" VARCHAR(30) NOT NULL,
  "full_name" VARCHAR(120) NOT NULL,
  "email" VARCHAR(160) NOT NULL,
  "password_hash" VARCHAR(255) NOT NULL,
  "phone" VARCHAR(20),
  "role_id" UUID NOT NULL,
  "assigned_modules" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "last_login_at" TIMESTAMPTZ(6),
  "deleted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "users_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "users_employee_code_key" ON "users"("employee_code");
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "users_role_id_idx" ON "users"("role_id");
CREATE INDEX "users_is_active_deleted_at_idx" ON "users"("is_active", "deleted_at");

CREATE TABLE "refresh_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "token_hash" VARCHAR(128) NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "revoked_at" TIMESTAMPTZ(6),
  "user_agent" VARCHAR(255),
  "ip_address" VARCHAR(64),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");
CREATE INDEX "refresh_tokens_user_id_revoked_at_idx" ON "refresh_tokens"("user_id", "revoked_at");
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens"("expires_at");

CREATE TABLE "factory_settings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "factory_name" VARCHAR(160) NOT NULL,
  "factory_code" VARCHAR(40) NOT NULL,
  "default_taluka" VARCHAR(80) NOT NULL DEFAULT 'Kopargaon',
  "default_district" VARCHAR(80) NOT NULL DEFAULT 'Ahilyanagar',
  "default_state" VARCHAR(80) NOT NULL DEFAULT 'Maharashtra',
  "default_pin_code" VARCHAR(12) NOT NULL DEFAULT '423601',
  "country" VARCHAR(60) NOT NULL DEFAULT 'India',
  "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
  "timezone" VARCHAR(60) NOT NULL DEFAULT 'Asia/Kolkata',
  "weight_unit" VARCHAR(20) NOT NULL DEFAULT 'tonne',
  "land_unit" VARCHAR(20) NOT NULL DEFAULT 'acre',
  "default_rate_per_tonne" DECIMAL(14,2) NOT NULL DEFAULT 3150.00,
  "contact_phone" VARCHAR(30),
  "contact_email" VARCHAR(160),
  "updated_by_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "factory_settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "factory_settings_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "factory_settings_factory_code_key" ON "factory_settings"("factory_code");

CREATE TABLE "villages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(100) NOT NULL,
  "taluka" VARCHAR(80) NOT NULL DEFAULT 'Kopargaon',
  "district" VARCHAR(80) NOT NULL DEFAULT 'Ahilyanagar',
  "state" VARCHAR(80) NOT NULL DEFAULT 'Maharashtra',
  "pin_code" VARCHAR(12) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "villages_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "villages_name_taluka_district_key" ON "villages"("name", "taluka", "district");
CREATE INDEX "villages_taluka_district_idx" ON "villages"("taluka", "district");

CREATE TABLE "crop_seasons" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(30) NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "start_date" DATE NOT NULL,
  "end_date" DATE NOT NULL,
  "base_rate_per_tonne" DECIMAL(14,2) NOT NULL,
  "status" "SeasonStatus" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "crop_seasons_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "crop_seasons_code_key" ON "crop_seasons"("code");
CREATE INDEX "crop_seasons_status_idx" ON "crop_seasons"("status");

CREATE TABLE "farmers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "farmer_code" VARCHAR(30) NOT NULL,
  "full_name" VARCHAR(140) NOT NULL,
  "father_name" VARCHAR(140) NOT NULL,
  "mobile_number" VARCHAR(20) NOT NULL,
  "address" VARCHAR(300) NOT NULL,
  "village_id" UUID,
  "village_name" VARCHAR(100) NOT NULL,
  "taluka" VARCHAR(80) NOT NULL DEFAULT 'Kopargaon',
  "district" VARCHAR(80) NOT NULL DEFAULT 'Ahilyanagar',
  "state" VARCHAR(80) NOT NULL DEFAULT 'Maharashtra',
  "pin_code" VARCHAR(12) NOT NULL,
  "aadhaar_encrypted" TEXT,
  "aadhaar_last4" VARCHAR(4),
  "bank_account_encrypted" TEXT,
  "bank_account_last4" VARCHAR(4),
  "bank_name" VARCHAR(120),
  "bank_ifsc" VARCHAR(20),
  "land_area_acres" DECIMAL(10,2) NOT NULL,
  "sugarcane_variety" VARCHAR(80) NOT NULL,
  "crop_season_id" UUID,
  "crop_season_label" VARCHAR(60) NOT NULL,
  "registration_date" DATE NOT NULL DEFAULT CURRENT_DATE,
  "status" "FarmerStatus" NOT NULL DEFAULT 'ACTIVE',
  "notes" TEXT,
  "deleted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "farmers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "farmers_village_id_fkey" FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "farmers_crop_season_id_fkey" FOREIGN KEY ("crop_season_id") REFERENCES "crop_seasons"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "farmers_farmer_code_key" ON "farmers"("farmer_code");
CREATE INDEX "farmers_full_name_idx" ON "farmers"("full_name");
CREATE INDEX "farmers_village_name_idx" ON "farmers"("village_name");
CREATE INDEX "farmers_mobile_number_idx" ON "farmers"("mobile_number");
CREATE INDEX "farmers_status_deleted_at_idx" ON "farmers"("status", "deleted_at");
CREATE INDEX "farmers_registration_date_idx" ON "farmers"("registration_date");
CREATE INDEX "farmers_crop_season_id_idx" ON "farmers"("crop_season_id");

CREATE TABLE "farmer_land" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "farmer_id" UUID NOT NULL,
  "village_id" UUID,
  "crop_season_id" UUID,
  "survey_number" VARCHAR(60) NOT NULL,
  "area_acres" DECIMAL(10,2) NOT NULL,
  "soil_type" VARCHAR(60) NOT NULL,
  "irrigation_type" VARCHAR(60) NOT NULL,
  "sugarcane_variety" VARCHAR(80) NOT NULL,
  "plantation_date" DATE,
  "expected_harvest_date" DATE,
  "status" "LandStatus" NOT NULL DEFAULT 'ACTIVE',
  "notes" VARCHAR(300),
  "deleted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "farmer_land_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "farmer_land_farmer_id_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "farmer_land_village_id_fkey" FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "farmer_land_crop_season_id_fkey" FOREIGN KEY ("crop_season_id") REFERENCES "crop_seasons"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "farmer_land_farmer_id_survey_number_key" ON "farmer_land"("farmer_id", "survey_number");
CREATE INDEX "farmer_land_farmer_id_deleted_at_idx" ON "farmer_land"("farmer_id", "deleted_at");
CREATE INDEX "farmer_land_crop_season_id_idx" ON "farmer_land"("crop_season_id");

CREATE TABLE "farmer_documents" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "farmer_id" UUID NOT NULL,
  "doc_type" VARCHAR(60) NOT NULL,
  "doc_name" VARCHAR(180) NOT NULL,
  "storage_key" VARCHAR(255) NOT NULL,
  "notes" VARCHAR(255),
  "uploaded_by_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "farmer_documents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "farmer_documents_farmer_id_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "farmer_documents_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "farmer_documents_farmer_id_idx" ON "farmer_documents"("farmer_id");

CREATE TABLE "sugarcane_deliveries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "supply_code" VARCHAR(30) NOT NULL,
  "farmer_id" UUID NOT NULL,
  "crop_season_id" UUID,
  "season_label" VARCHAR(60) NOT NULL,
  "delivery_date" DATE NOT NULL,
  "vehicle_number" VARCHAR(30) NOT NULL,
  "sugarcane_variety" VARCHAR(80) NOT NULL,
  "net_weight_tonnes" DECIMAL(12,3) NOT NULL CHECK ("net_weight_tonnes" > 0),
  "quality_grade" "QualityGrade" NOT NULL DEFAULT 'A',
  "brix_percent" DECIMAL(5,2),
  "receipt_number" VARCHAR(40) NOT NULL,
  "notes" VARCHAR(300),
  "recorded_by_id" UUID,
  "deleted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sugarcane_deliveries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sugarcane_deliveries_farmer_id_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "sugarcane_deliveries_crop_season_id_fkey" FOREIGN KEY ("crop_season_id") REFERENCES "crop_seasons"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "sugarcane_deliveries_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "sugarcane_deliveries_supply_code_key" ON "sugarcane_deliveries"("supply_code");
CREATE UNIQUE INDEX "sugarcane_deliveries_receipt_number_key" ON "sugarcane_deliveries"("receipt_number");
CREATE INDEX "sugarcane_deliveries_farmer_id_delivery_date_idx" ON "sugarcane_deliveries"("farmer_id", "delivery_date");
CREATE INDEX "sugarcane_deliveries_crop_season_id_idx" ON "sugarcane_deliveries"("crop_season_id");
CREATE INDEX "sugarcane_deliveries_delivery_date_idx" ON "sugarcane_deliveries"("delivery_date");
CREATE INDEX "sugarcane_deliveries_deleted_at_idx" ON "sugarcane_deliveries"("deleted_at");

CREATE TABLE "weighment_records" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "weighment_code" VARCHAR(30) NOT NULL,
  "farmer_id" UUID NOT NULL,
  "delivery_id" UUID,
  "vehicle_number" VARCHAR(30) NOT NULL,
  "gross_weight_tonnes" DECIMAL(12,3) NOT NULL CHECK ("gross_weight_tonnes" > 0),
  "tare_weight_tonnes" DECIMAL(12,3) NOT NULL CHECK ("tare_weight_tonnes" >= 0),
  "net_weight_tonnes" DECIMAL(12,3) NOT NULL CHECK ("net_weight_tonnes" >= 0 AND "net_weight_tonnes" = "gross_weight_tonnes" - "tare_weight_tonnes"),
  "weighment_date" TIMESTAMPTZ(6) NOT NULL,
  "weighbridge_ref" VARCHAR(50) NOT NULL,
  "notes" VARCHAR(300),
  "recorded_by_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "weighment_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "weighment_records_farmer_id_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "weighment_records_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "sugarcane_deliveries"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "weighment_records_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "weighment_records_weighment_code_key" ON "weighment_records"("weighment_code");
CREATE INDEX "weighment_records_farmer_id_weighment_date_idx" ON "weighment_records"("farmer_id", "weighment_date");
CREATE INDEX "weighment_records_delivery_id_idx" ON "weighment_records"("delivery_id");
CREATE INDEX "weighment_records_weighment_date_idx" ON "weighment_records"("weighment_date");

CREATE TABLE "payments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "payment_code" VARCHAR(30) NOT NULL,
  "farmer_id" UUID NOT NULL,
  "crop_season_id" UUID,
  "sugarcane_quantity" DECIMAL(12,3) NOT NULL CHECK ("sugarcane_quantity" > 0),
  "rate_per_tonne" DECIMAL(14,2) NOT NULL CHECK ("rate_per_tonne" >= 0),
  "total_payable" DECIMAL(14,2) NOT NULL CHECK ("total_payable" >= 0),
  "previous_outstanding" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  "advance_payment" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  "amount_paid" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  "remaining_balance" DECIMAL(14,2) NOT NULL,
  "payment_date" DATE NOT NULL,
  "payment_reference" VARCHAR(80),
  "payment_status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "notes" VARCHAR(300),
  "created_by_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payments_farmer_id_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "payments_crop_season_id_fkey" FOREIGN KEY ("crop_season_id") REFERENCES "crop_seasons"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "payments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "payments_payment_code_key" ON "payments"("payment_code");
CREATE INDEX "payments_farmer_id_payment_date_idx" ON "payments"("farmer_id", "payment_date");
CREATE INDEX "payments_payment_status_idx" ON "payments"("payment_status");
CREATE INDEX "payments_crop_season_id_idx" ON "payments"("crop_season_id");

CREATE TABLE "payment_transactions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "payment_id" UUID NOT NULL,
  "farmer_id" UUID NOT NULL,
  "transaction_type" "PaymentTransactionType" NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL CHECK ("amount" > 0),
  "payment_mode" "PaymentMode" NOT NULL DEFAULT 'NEFT',
  "reference_number" VARCHAR(80) NOT NULL,
  "transaction_date" TIMESTAMPTZ(6) NOT NULL,
  "remarks" VARCHAR(255),
  "recorded_by_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_transactions_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "payment_transactions_farmer_id_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "payment_transactions_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "payment_transactions_payment_id_idx" ON "payment_transactions"("payment_id");
CREATE INDEX "payment_transactions_farmer_id_transaction_date_idx" ON "payment_transactions"("farmer_id", "transaction_date");

CREATE TABLE "audit_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "user_email" VARCHAR(160),
  "user_role" VARCHAR(40),
  "actor_type" "ActorType" NOT NULL DEFAULT 'USER',
  "action" VARCHAR(100) NOT NULL,
  "entity_type" VARCHAR(60) NOT NULL,
  "entity_id" VARCHAR(80),
  "details" JSONB,
  "ip_address" VARCHAR(64),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "audit_logs_user_id_idx" ON "audit_logs"("user_id");
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

CREATE TABLE "ai_pending_confirmations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "tool_name" VARCHAR(80) NOT NULL,
  "tool_args" JSONB NOT NULL,
  "summary" VARCHAR(500) NOT NULL,
  "status" "ConfirmationStatus" NOT NULL DEFAULT 'PENDING',
  "result_data" JSONB,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "resolved_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_pending_confirmations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ai_pending_confirmations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ai_pending_confirmations_user_id_status_idx" ON "ai_pending_confirmations"("user_id", "status");
CREATE INDEX "ai_pending_confirmations_expires_at_idx" ON "ai_pending_confirmations"("expires_at");

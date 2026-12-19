-- Smart Sugar Factory Management System - Initial PostgreSQL Schema
-- Default Region: Kopargaon Taluka, Ahilyanagar District, Maharashtra, India
-- Currency: INR | Units: Metric Tonnes / Acres | Timezone: Asia/Kolkata

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
DO $$ BEGIN CREATE TYPE "RoleName" AS ENUM ('SUPER_ADMIN', 'FACTORY_ADMIN', 'EMPLOYEE', 'ACCOUNTS_MANAGER', 'DATA_ENTRY_OPERATOR'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "FarmerStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "SeasonStatus" AS ENUM ('UPCOMING', 'ACTIVE', 'CLOSED'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "LandStatus" AS ENUM ('ACTIVE', 'FALLOW', 'HARVESTED'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "QualityGrade" AS ENUM ('A', 'B', 'C'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PARTIAL', 'PAID', 'OVERDUE'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "PaymentTransactionType" AS ENUM ('ADVANCE', 'INSTALLMENT', 'FINAL_SETTLEMENT', 'ADJUSTMENT'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "PaymentMode" AS ENUM ('NEFT', 'RTGS', 'IMPS', 'UPI', 'CHEQUE', 'CASH'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "ActorType" AS ENUM ('USER', 'AI_AGENT', 'SYSTEM'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "ConfirmationStatus" AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'EXECUTED', 'FAILED'); EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Roles & Permissions
CREATE TABLE IF NOT EXISTS "roles" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" "RoleName" NOT NULL UNIQUE,
  "display_name" VARCHAR(80) NOT NULL,
  "description" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "permissions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "code" VARCHAR(80) NOT NULL UNIQUE,
  "module" VARCHAR(50) NOT NULL,
  "action" VARCHAR(40) NOT NULL,
  "description" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "permissions_module_idx" ON "permissions"("module");

CREATE TABLE IF NOT EXISTS "role_permissions" (
  "role_id" UUID NOT NULL REFERENCES "roles"("id") ON DELETE CASCADE,
  "permission_id" UUID NOT NULL REFERENCES "permissions"("id") ON DELETE CASCADE,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("role_id", "permission_id")
);

-- Users & Refresh Tokens
CREATE TABLE IF NOT EXISTS "users" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "employee_code" VARCHAR(30) NOT NULL UNIQUE,
  "full_name" VARCHAR(120) NOT NULL,
  "email" VARCHAR(160) NOT NULL UNIQUE,
  "password_hash" VARCHAR(255) NOT NULL,
  "phone" VARCHAR(20),
  "role_id" UUID NOT NULL REFERENCES "roles"("id") ON DELETE RESTRICT,
  "assigned_modules" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "last_login_at" TIMESTAMPTZ(6),
  "deleted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "users_role_id_idx" ON "users"("role_id");
CREATE INDEX IF NOT EXISTS "users_active_deleted_idx" ON "users"("is_active", "deleted_at");

CREATE TABLE IF NOT EXISTS "refresh_tokens" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" VARCHAR(128) NOT NULL UNIQUE,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "revoked_at" TIMESTAMPTZ(6),
  "user_agent" VARCHAR(255),
  "ip_address" VARCHAR(64),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "refresh_tokens_user_revoked_idx" ON "refresh_tokens"("user_id", "revoked_at");
CREATE INDEX IF NOT EXISTS "refresh_tokens_expires_at_idx" ON "refresh_tokens"("expires_at");

-- Master Data & Factory Settings
CREATE TABLE IF NOT EXISTS "factory_settings" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "factory_name" VARCHAR(160) NOT NULL,
  "factory_code" VARCHAR(40) NOT NULL UNIQUE,
  "default_taluka" VARCHAR(80) NOT NULL DEFAULT 'Kopargaon',
  "default_district" VARCHAR(80) NOT NULL DEFAULT 'Ahilyanagar',
  "default_state" VARCHAR(80) NOT NULL DEFAULT 'Maharashtra',
  "default_pin_code" VARCHAR(12) NOT NULL DEFAULT '423601',
  "country" VARCHAR(60) NOT NULL DEFAULT 'India',
  "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
  "timezone" VARCHAR(60) NOT NULL DEFAULT 'Asia/Kolkata',
  "weight_unit" VARCHAR(20) NOT NULL DEFAULT 'tonne',
  "land_unit" VARCHAR(20) NOT NULL DEFAULT 'acre',
  "default_rate_per_tonne" DECIMAL(14, 2) NOT NULL DEFAULT 3150.00 CHECK ("default_rate_per_tonne" >= 0),
  "contact_phone" VARCHAR(30),
  "contact_email" VARCHAR(160),
  "updated_by_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "villages" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" VARCHAR(100) NOT NULL,
  "taluka" VARCHAR(80) NOT NULL DEFAULT 'Kopargaon',
  "district" VARCHAR(80) NOT NULL DEFAULT 'Ahilyanagar',
  "state" VARCHAR(80) NOT NULL DEFAULT 'Maharashtra',
  "pin_code" VARCHAR(12) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("name", "taluka", "district")
);
CREATE INDEX IF NOT EXISTS "villages_taluka_district_idx" ON "villages"("taluka", "district");

CREATE TABLE IF NOT EXISTS "crop_seasons" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "code" VARCHAR(30) NOT NULL UNIQUE,
  "name" VARCHAR(100) NOT NULL,
  "start_date" DATE NOT NULL,
  "end_date" DATE NOT NULL,
  "base_rate_per_tonne" DECIMAL(14, 2) NOT NULL CHECK ("base_rate_per_tonne" >= 0),
  "status" "SeasonStatus" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "crop_seasons_status_idx" ON "crop_seasons"("status");

-- Farmers & Land
CREATE TABLE IF NOT EXISTS "farmers" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "farmer_code" VARCHAR(30) NOT NULL UNIQUE,
  "full_name" VARCHAR(140) NOT NULL,
  "father_name" VARCHAR(140) NOT NULL,
  "mobile_number" VARCHAR(20) NOT NULL,
  "address" VARCHAR(300) NOT NULL,
  "village_id" UUID REFERENCES "villages"("id") ON DELETE SET NULL,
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
  "land_area_acres" DECIMAL(10, 2) NOT NULL CHECK ("land_area_acres" >= 0),
  "sugarcane_variety" VARCHAR(80) NOT NULL,
  "crop_season_id" UUID REFERENCES "crop_seasons"("id") ON DELETE SET NULL,
  "crop_season_label" VARCHAR(60) NOT NULL,
  "registration_date" DATE NOT NULL DEFAULT CURRENT_DATE,
  "status" "FarmerStatus" NOT NULL DEFAULT 'ACTIVE',
  "notes" TEXT,
  "deleted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "farmers_full_name_idx" ON "farmers"("full_name");
CREATE INDEX IF NOT EXISTS "farmers_village_name_idx" ON "farmers"("village_name");
CREATE INDEX IF NOT EXISTS "farmers_mobile_number_idx" ON "farmers"("mobile_number");
CREATE INDEX IF NOT EXISTS "farmers_status_deleted_idx" ON "farmers"("status", "deleted_at");
CREATE INDEX IF NOT EXISTS "farmers_registration_date_idx" ON "farmers"("registration_date");
CREATE INDEX IF NOT EXISTS "farmers_crop_season_id_idx" ON "farmers"("crop_season_id");

CREATE TABLE IF NOT EXISTS "farmer_land" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "farmer_id" UUID NOT NULL REFERENCES "farmers"("id") ON DELETE RESTRICT,
  "village_id" UUID REFERENCES "villages"("id") ON DELETE SET NULL,
  "crop_season_id" UUID REFERENCES "crop_seasons"("id") ON DELETE SET NULL,
  "survey_number" VARCHAR(60) NOT NULL,
  "area_acres" DECIMAL(10, 2) NOT NULL CHECK ("area_acres" > 0),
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
  UNIQUE ("farmer_id", "survey_number")
);
CREATE INDEX IF NOT EXISTS "farmer_land_farmer_deleted_idx" ON "farmer_land"("farmer_id", "deleted_at");
CREATE INDEX IF NOT EXISTS "farmer_land_crop_season_id_idx" ON "farmer_land"("crop_season_id");

CREATE TABLE IF NOT EXISTS "farmer_documents" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "farmer_id" UUID NOT NULL REFERENCES "farmers"("id") ON DELETE RESTRICT,
  "doc_type" VARCHAR(60) NOT NULL,
  "doc_name" VARCHAR(180) NOT NULL,
  "storage_key" VARCHAR(255) NOT NULL,
  "notes" VARCHAR(255),
  "uploaded_by_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "farmer_documents_farmer_id_idx" ON "farmer_documents"("farmer_id");

-- Sugarcane Supply & Weighment
CREATE TABLE IF NOT EXISTS "sugarcane_deliveries" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "supply_code" VARCHAR(30) NOT NULL UNIQUE,
  "farmer_id" UUID NOT NULL REFERENCES "farmers"("id") ON DELETE RESTRICT,
  "crop_season_id" UUID REFERENCES "crop_seasons"("id") ON DELETE SET NULL,
  "season_label" VARCHAR(60) NOT NULL,
  "delivery_date" DATE NOT NULL,
  "vehicle_number" VARCHAR(30) NOT NULL,
  "sugarcane_variety" VARCHAR(80) NOT NULL,
  "net_weight_tonnes" DECIMAL(12, 3) NOT NULL CHECK ("net_weight_tonnes" > 0),
  "quality_grade" "QualityGrade" NOT NULL DEFAULT 'A',
  "brix_percent" DECIMAL(5, 2) CHECK ("brix_percent" IS NULL OR ("brix_percent" >= 0 AND "brix_percent" <= 100)),
  "receipt_number" VARCHAR(40) NOT NULL UNIQUE,
  "notes" VARCHAR(300),
  "recorded_by_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "deleted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "sugarcane_deliveries_farmer_date_idx" ON "sugarcane_deliveries"("farmer_id", "delivery_date");
CREATE INDEX IF NOT EXISTS "sugarcane_deliveries_crop_season_id_idx" ON "sugarcane_deliveries"("crop_season_id");
CREATE INDEX IF NOT EXISTS "sugarcane_deliveries_delivery_date_idx" ON "sugarcane_deliveries"("delivery_date");
CREATE INDEX IF NOT EXISTS "sugarcane_deliveries_deleted_at_idx" ON "sugarcane_deliveries"("deleted_at");

CREATE TABLE IF NOT EXISTS "weighment_records" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "weighment_code" VARCHAR(30) NOT NULL UNIQUE,
  "farmer_id" UUID NOT NULL REFERENCES "farmers"("id") ON DELETE RESTRICT,
  "delivery_id" UUID REFERENCES "sugarcane_deliveries"("id") ON DELETE SET NULL,
  "vehicle_number" VARCHAR(30) NOT NULL,
  "gross_weight_tonnes" DECIMAL(12, 3) NOT NULL CHECK ("gross_weight_tonnes" > 0),
  "tare_weight_tonnes" DECIMAL(12, 3) NOT NULL CHECK ("tare_weight_tonnes" >= 0),
  "net_weight_tonnes" DECIMAL(12, 3) NOT NULL CHECK ("net_weight_tonnes" >= 0),
  "weighment_date" TIMESTAMPTZ(6) NOT NULL,
  "weighbridge_ref" VARCHAR(50) NOT NULL,
  "notes" VARCHAR(300),
  "recorded_by_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "weighment_net_check" CHECK ("net_weight_tonnes" = "gross_weight_tonnes" - "tare_weight_tonnes")
);
CREATE INDEX IF NOT EXISTS "weighment_records_farmer_date_idx" ON "weighment_records"("farmer_id", "weighment_date");
CREATE INDEX IF NOT EXISTS "weighment_records_delivery_id_idx" ON "weighment_records"("delivery_id");
CREATE INDEX IF NOT EXISTS "weighment_records_weighment_date_idx" ON "weighment_records"("weighment_date");

-- Payments & Ledger
CREATE TABLE IF NOT EXISTS "payments" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "payment_code" VARCHAR(30) NOT NULL UNIQUE,
  "farmer_id" UUID NOT NULL REFERENCES "farmers"("id") ON DELETE RESTRICT,
  "crop_season_id" UUID REFERENCES "crop_seasons"("id") ON DELETE SET NULL,
  "sugarcane_quantity" DECIMAL(12, 3) NOT NULL CHECK ("sugarcane_quantity" > 0),
  "rate_per_tonne" DECIMAL(14, 2) NOT NULL CHECK ("rate_per_tonne" >= 0),
  "total_payable" DECIMAL(14, 2) NOT NULL CHECK ("total_payable" >= 0),
  "previous_outstanding" DECIMAL(14, 2) NOT NULL DEFAULT 0.00 CHECK ("previous_outstanding" >= 0),
  "advance_payment" DECIMAL(14, 2) NOT NULL DEFAULT 0.00 CHECK ("advance_payment" >= 0),
  "amount_paid" DECIMAL(14, 2) NOT NULL DEFAULT 0.00 CHECK ("amount_paid" >= 0),
  "remaining_balance" DECIMAL(14, 2) NOT NULL,
  "payment_date" DATE NOT NULL,
  "payment_reference" VARCHAR(80),
  "payment_status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "notes" VARCHAR(300),
  "created_by_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "payments_farmer_date_idx" ON "payments"("farmer_id", "payment_date");
CREATE INDEX IF NOT EXISTS "payments_status_idx" ON "payments"("payment_status");
CREATE INDEX IF NOT EXISTS "payments_crop_season_id_idx" ON "payments"("crop_season_id");

CREATE TABLE IF NOT EXISTS "payment_transactions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "payment_id" UUID NOT NULL REFERENCES "payments"("id") ON DELETE RESTRICT,
  "farmer_id" UUID NOT NULL REFERENCES "farmers"("id") ON DELETE RESTRICT,
  "transaction_type" "PaymentTransactionType" NOT NULL,
  "amount" DECIMAL(14, 2) NOT NULL CHECK ("amount" > 0),
  "payment_mode" "PaymentMode" NOT NULL DEFAULT 'NEFT',
  "reference_number" VARCHAR(80) NOT NULL,
  "transaction_date" TIMESTAMPTZ(6) NOT NULL,
  "remarks" VARCHAR(255),
  "recorded_by_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "payment_transactions_payment_id_idx" ON "payment_transactions"("payment_id");
CREATE INDEX IF NOT EXISTS "payment_transactions_farmer_date_idx" ON "payment_transactions"("farmer_id", "transaction_date");

-- Audit Logs & AI Pending Confirmations
CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "user_email" VARCHAR(160),
  "user_role" VARCHAR(40),
  "actor_type" "ActorType" NOT NULL DEFAULT 'USER',
  "action" VARCHAR(100) NOT NULL,
  "entity_type" VARCHAR(60) NOT NULL,
  "entity_id" VARCHAR(80),
  "details" JSONB,
  "ip_address" VARCHAR(64),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "audit_logs_user_id_idx" ON "audit_logs"("user_id");
CREATE INDEX IF NOT EXISTS "audit_logs_action_idx" ON "audit_logs"("action");
CREATE INDEX IF NOT EXISTS "audit_logs_entity_idx" ON "audit_logs"("entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "audit_logs_created_at_idx" ON "audit_logs"("created_at");

CREATE TABLE IF NOT EXISTS "ai_pending_confirmations" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "tool_name" VARCHAR(80) NOT NULL,
  "tool_args" JSONB NOT NULL,
  "summary" VARCHAR(500) NOT NULL,
  "status" "ConfirmationStatus" NOT NULL DEFAULT 'PENDING',
  "result_data" JSONB,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "resolved_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "ai_pending_confirmations_user_status_idx" ON "ai_pending_confirmations"("user_id", "status");
CREATE INDEX IF NOT EXISTS "ai_pending_confirmations_expires_at_idx" ON "ai_pending_confirmations"("expires_at");

-- Smart Sugar Factory Management System - SQL Seed Reference
-- NOTE: For full password hashing (bcrypt) and AES-256-GCM field encryption of
-- fictional Aadhaar/bank identifiers, run the TypeScript seed script:
--   npm run db:seed
--
-- All farmer names, contacts, Aadhaar numbers, and bank account numbers below
-- are 100% FICTIONAL synthetic sample records for development and testing.
-- Farmers are listed in alphabetical order by full_name.

INSERT INTO "factory_settings" (
  "factory_name", "factory_code", "default_taluka", "default_district",
  "default_state", "default_pin_code", "country", "currency", "timezone",
  "weight_unit", "land_unit", "default_rate_per_tonne", "contact_phone", "contact_email"
)
VALUES (
  'Kopargaon Sahakari Smart Sugar Factory', 'KSSSF-001', 'Kopargaon', 'Ahilyanagar',
  'Maharashtra', '423601', 'India', 'INR', 'Asia/Kolkata',
  'tonne', 'acre', 3150.00, '+91-2423-000100', 'office@kopargaonsugar.example'
)
ON CONFLICT ("factory_code") DO NOTHING;

INSERT INTO "villages" ("name", "taluka", "district", "state", "pin_code") VALUES
  ('Kopargaon', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423601'),
  ('Sanvatsar', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423601'),
  ('Pohegaon', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423605'),
  ('Puntamba', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '413707'),
  ('Kokamthan', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423601'),
  ('Suregaon', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423603'),
  ('Manjari', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423601'),
  ('Kolpewadi', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423602'),
  ('Velapur', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423604'),
  ('Chas', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423601')
ON CONFLICT ("name", "taluka", "district") DO NOTHING;

INSERT INTO "crop_seasons" ("code", "name", "start_date", "end_date", "base_rate_per_tonne", "status") VALUES
  ('2025-26', 'Crushing Season 2025-26', '2025-11-01', '2026-04-30', 3050.00, 'CLOSED'),
  ('2026-27', 'Crushing Season 2026-27', '2026-10-15', '2027-04-30', 3150.00, 'ACTIVE')
ON CONFLICT ("code") DO NOTHING;

-- Sample farmers (alphabetical order, fictional details only)
INSERT INTO "farmers" (
  "farmer_code", "full_name", "father_name", "mobile_number", "address",
  "village_name", "taluka", "district", "state", "pin_code",
  "aadhaar_last4", "bank_account_last4", "bank_name", "bank_ifsc",
  "land_area_acres", "sugarcane_variety", "crop_season_label",
  "registration_date", "status"
) VALUES
  ('KPG-F-001', 'Ajay Bhosale', 'Suresh Bhosale', '9800000101', 'Plot 12, Shinde Vasti, Kopargaon', 'Kopargaon', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423601', '0101', '1001', 'Sample Coop Bank', 'SAMP0001001', 6.50, 'Co-86032', '2026-27', '2026-01-10', 'ACTIVE'),
  ('KPG-F-002', 'Amit Jadhav', 'Ramesh Jadhav', '9800000102', 'Near Canal Road, Sanvatsar', 'Sanvatsar', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423601', '0102', '1002', 'Sample Coop Bank', 'SAMP0001001', 4.25, 'CoM-0265', '2026-27', '2026-01-18', 'ACTIVE'),
  ('KPG-F-003', 'Anil Shinde', 'Prakash Shinde', '9800000103', 'Main Road, Pohegaon', 'Pohegaon', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423605', '0103', '1003', 'Sample Gramin Bank', 'SAMP0001002', 8.00, 'Co-86032', '2026-27', '2026-02-02', 'ACTIVE'),
  ('KPG-F-004', 'Ganesh Patil', 'Vasant Patil', '9800000104', 'Godavari Bank Lane, Puntamba', 'Puntamba', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '413707', '0104', '1004', 'Sample Coop Bank', 'SAMP0001001', 7.20, 'CoVSI-9805', '2026-27', '2026-02-15', 'ACTIVE'),
  ('KPG-F-005', 'Kiran Pawar', 'Dattatray Pawar', '9800000105', 'Sugar Mill Road, Kokamthan', 'Kokamthan', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423601', '0105', '1005', 'Sample State Bank', 'SAMP0001003', 3.75, 'Co-86032', '2026-27', '2026-03-01', 'ACTIVE'),
  ('KPG-F-006', 'Mahesh More', 'Ashok More', '9800000106', 'East Colony, Suregaon', 'Suregaon', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423603', '0106', '1006', 'Sample Gramin Bank', 'SAMP0001002', 5.50, 'CoM-0265', '2026-27', '2026-03-12', 'ACTIVE'),
  ('KPG-F-007', 'Nitin Gaikwad', 'Balasaheb Gaikwad', '9800000107', 'Manjari Phata, Kopargaon', 'Manjari', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423601', '0107', '1007', 'Sample Coop Bank', 'SAMP0001001', 9.00, 'Co-86032', '2026-27', '2026-04-04', 'ACTIVE'),
  ('KPG-F-008', 'Prakash Wagh', 'Subhash Wagh', '9800000108', 'Station Road, Kolpewadi', 'Kolpewadi', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423602', '0108', '1008', 'Sample State Bank', 'SAMP0001003', 4.80, 'MS-10001', '2026-27', '2026-05-09', 'ACTIVE'),
  ('KPG-F-009', 'Rahul Deshmukh', 'Sanjay Deshmukh', '9800000109', 'Kopargaon-Shirdi Road, Velapur', 'Velapur', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423604', '0109', '1009', 'Sample Coop Bank', 'SAMP0001001', 11.40, 'Co-86032', '2026-27', '2026-06-21', 'ACTIVE'),
  ('KPG-F-010', 'Sunil Chavan', 'Vijay Chavan', '9800000110', 'Chas Gavthan, Kopargaon', 'Chas', 'Kopargaon', 'Ahilyanagar', 'Maharashtra', '423601', '0110', '1010', 'Sample Gramin Bank', 'SAMP0001002', 5.10, 'CoVSI-9805', '2026-27', '2026-07-14', 'ACTIVE')
ON CONFLICT ("farmer_code") DO NOTHING;

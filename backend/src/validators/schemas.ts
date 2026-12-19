import { z } from 'zod';

export const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid UUID identifier'),
});

// Auth
export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password is required').max(128),
});

// Farmers
export const createFarmerBodySchema = z.object({
  fullName: z.string().trim().min(2).max(140),
  fatherName: z.string().trim().min(2).max(140),
  mobileNumber: z.string().trim().regex(/^[0-9+\-\s]{10,15}$/, 'Valid mobile number required'),
  address: z.string().trim().min(3).max(300),
  villageName: z.string().trim().min(2).max(100),
  taluka: z.string().trim().min(2).max(80).optional(),
  district: z.string().trim().min(2).max(80).optional(),
  state: z.string().trim().min(2).max(80).optional(),
  pinCode: z.string().trim().regex(/^\d{6}$/, 'PIN code must be 6 digits'),
  aadhaarNumber: z
    .string()
    .trim()
    .regex(/^\d{12}$/, 'Aadhaar must be 12 digits (use synthetic numbers in dev)')
    .optional()
    .or(z.literal('')),
  bankAccountNumber: z
    .string()
    .trim()
    .regex(/^\d{9,18}$/, 'Bank account must be 9-18 digits')
    .optional()
    .or(z.literal('')),
  bankName: z.string().trim().max(120).optional().or(z.literal('')),
  bankIfsc: z.string().trim().max(20).optional().or(z.literal('')),
  landAreaAcres: z.coerce.number().positive().max(1000),
  sugarcaneVariety: z.string().trim().min(2).max(80),
  cropSeasonId: z.string().uuid().optional().nullable(),
  cropSeasonLabel: z.string().trim().max(60).optional(),
  registrationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).default('ACTIVE'),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const updateFarmerBodySchema = createFarmerBodySchema.partial();

export const farmerDocumentBodySchema = z.object({
  docType: z.string().trim().min(2).max(60),
  docName: z.string().trim().min(2).max(180),
  storageKey: z.string().trim().min(2).max(255),
  notes: z.string().trim().max(255).optional(),
});

// Supply
export const createSupplyBodySchema = z.object({
  farmerId: z.string().uuid(),
  cropSeasonId: z.string().uuid().optional().nullable(),
  seasonLabel: z.string().trim().min(2).max(60).optional(),
  deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  vehicleNumber: z.string().trim().min(4).max(30),
  sugarcaneVariety: z.string().trim().min(2).max(80),
  netWeightTonnes: z.coerce.number().positive().max(500),
  qualityGrade: z.enum(['A', 'B', 'C']).default('A'),
  brixPercent: z.coerce.number().min(0).max(100).optional().nullable(),
  receiptNumber: z.string().trim().min(3).max(40).optional(),
  notes: z.string().trim().max(300).optional(),
});

export const updateSupplyBodySchema = createSupplyBodySchema.partial();

// Weighments
export const createWeighmentBodySchema = z
  .object({
    farmerId: z.string().uuid(),
    deliveryId: z.string().uuid().optional().nullable(),
    vehicleNumber: z.string().trim().min(4).max(30),
    grossWeightTonnes: z.coerce.number().positive().max(500),
    tareWeightTonnes: z.coerce.number().min(0).max(500),
    weighmentDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
    weighbridgeRef: z.string().trim().min(2).max(50),
    notes: z.string().trim().max(300).optional(),
  })
  .refine((d) => d.grossWeightTonnes >= d.tareWeightTonnes, {
    message: 'Gross weight must be greater than or equal to tare weight (net weight cannot be negative).',
    path: ['grossWeightTonnes'],
  });

// Payments
export const createPaymentBodySchema = z.object({
  farmerId: z.string().uuid(),
  cropSeasonId: z.string().uuid().optional().nullable(),
  sugarcaneQuantity: z.coerce.number().positive().max(100000),
  ratePerTonne: z.coerce.number().min(0).max(100000),
  previousOutstanding: z.coerce.number().min(0).default(0),
  advancePayment: z.coerce.number().min(0).default(0),
  amountPaid: z.coerce.number().min(0).default(0),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paymentReference: z.string().trim().max(80).optional(),
  paymentMode: z.enum(['NEFT', 'RTGS', 'IMPS', 'UPI', 'CHEQUE', 'CASH']).default('NEFT'),
  notes: z.string().trim().max(300).optional(),
});

export const addPaymentTransactionBodySchema = z.object({
  transactionType: z.enum(['ADVANCE', 'INSTALLMENT', 'FINAL_SETTLEMENT', 'ADJUSTMENT']),
  amount: z.coerce.number().positive().max(100000000),
  paymentMode: z.enum(['NEFT', 'RTGS', 'IMPS', 'UPI', 'CHEQUE', 'CASH']).default('NEFT'),
  referenceNumber: z.string().trim().min(3).max(80),
  transactionDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
  remarks: z.string().trim().max(255).optional(),
});

// Land & Crop Seasons
export const createLandBodySchema = z.object({
  farmerId: z.string().uuid(),
  villageId: z.string().uuid().optional().nullable(),
  cropSeasonId: z.string().uuid().optional().nullable(),
  surveyNumber: z.string().trim().min(1).max(60),
  areaAcres: z.coerce.number().positive().max(1000),
  soilType: z.string().trim().min(2).max(60),
  irrigationType: z.string().trim().min(2).max(60),
  sugarcaneVariety: z.string().trim().min(2).max(80),
  plantationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  expectedHarvestDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  status: z.enum(['ACTIVE', 'FALLOW', 'HARVESTED']).default('ACTIVE'),
  notes: z.string().trim().max(300).optional(),
});

export const updateLandBodySchema = createLandBodySchema.partial();

export const createSeasonBodySchema = z.object({
  code: z.string().trim().min(3).max(30),
  name: z.string().trim().min(3).max(100),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  baseRatePerTonne: z.coerce.number().min(0).max(100000),
  status: z.enum(['UPCOMING', 'ACTIVE', 'CLOSED']).default('UPCOMING'),
});

// Users / Employees
export const createUserBodySchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[0-9]/, 'Password must contain a number'),
  phone: z.string().trim().max(20).optional(),
  roleName: z.enum(['SUPER_ADMIN', 'FACTORY_ADMIN', 'EMPLOYEE', 'ACCOUNTS_MANAGER', 'DATA_ENTRY_OPERATOR']),
  assignedModules: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
});

export const updateUserBodySchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(20).optional(),
  roleName: z.enum(['SUPER_ADMIN', 'FACTORY_ADMIN', 'EMPLOYEE', 'ACCOUNTS_MANAGER', 'DATA_ENTRY_OPERATOR']).optional(),
  assignedModules: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).max(128).optional(),
});

// Settings & Villages
export const updateSettingsBodySchema = z.object({
  factoryName: z.string().trim().min(2).max(160).optional(),
  defaultTaluka: z.string().trim().min(2).max(80).optional(),
  defaultDistrict: z.string().trim().min(2).max(80).optional(),
  defaultState: z.string().trim().min(2).max(80).optional(),
  defaultPinCode: z.string().trim().regex(/^\d{6}$/).optional(),
  country: z.string().trim().min(2).max(60).optional(),
  currency: z.string().trim().min(3).max(10).optional(),
  timezone: z.string().trim().min(3).max(60).optional(),
  defaultRatePerTonne: z.coerce.number().min(0).max(100000).optional(),
  contactPhone: z.string().trim().max(30).optional(),
  contactEmail: z.string().trim().email().max(160).optional().or(z.literal('')),
});

export const createVillageBodySchema = z.object({
  name: z.string().trim().min(2).max(100),
  taluka: z.string().trim().min(2).max(80).optional(),
  district: z.string().trim().min(2).max(80).optional(),
  state: z.string().trim().min(2).max(80).optional(),
  pinCode: z.string().trim().regex(/^\d{6}$/),
  isActive: z.boolean().default(true),
});

// AI Assistant
export const aiChatBodySchema = z.object({
  message: z.string().trim().min(1).max(2000),
  previousResponseId: z.string().max(120).optional().nullable(),
});

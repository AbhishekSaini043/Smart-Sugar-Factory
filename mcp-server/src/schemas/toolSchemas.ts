import { z } from 'zod';

export const getAllFarmersSchema = {
  page: z.number().int().min(1).default(1).describe('Page number (default 1)'),
  limit: z.number().int().min(1).max(100).default(25).describe('Records per page (max 100)'),
  status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).optional().describe('Filter by farmer status'),
  minLandAcres: z.number().min(0).optional().describe('Filter farmers with land area >= this value (acres)'),
  sortOrder: z.enum(['asc', 'desc']).default('asc').describe('Alphabetical sort order by full name'),
};

export const getFarmerByIdSchema = {
  farmerId: z.string().min(1).max(60).describe('Farmer UUID or Farmer Code (e.g., KPG-F-001)'),
};

export const searchFarmerSchema = {
  query: z.string().min(1).max(100).describe('Search by farmer name, farmer code, mobile number, or village'),
  minLandAcres: z.number().min(0).optional().describe('Minimum land area in acres'),
  maxLandAcres: z.number().min(0).optional().describe('Maximum land area in acres'),
  sugarcaneVariety: z.string().max(80).optional().describe('Filter by sugarcane variety (e.g., Co-86032)'),
};

export const getFarmersByVillageSchema = {
  village: z.string().min(1).max(100).describe('Village name (e.g., Kopargaon, Pohegaon, Puntamba)'),
};

export const createFarmerSchema = {
  fullName: z.string().min(2).max(140).describe('Farmer full name'),
  fatherName: z.string().min(2).max(140).describe('Father name'),
  mobileNumber: z.string().regex(/^[0-9+\-\s]{10,15}$/, 'Valid mobile number required').describe('10-digit mobile number'),
  address: z.string().min(3).max(300).describe('Full address'),
  villageName: z.string().min(2).max(100).describe('Village name'),
  taluka: z.string().min(2).max(80).optional().describe('Taluka (defaults to factory setting)'),
  district: z.string().min(2).max(80).optional().describe('District (defaults to factory setting)'),
  state: z.string().min(2).max(80).optional().describe('State (defaults to factory setting)'),
  pinCode: z.string().regex(/^\d{6}$/, 'PIN code must be 6 digits').describe('6-digit Indian PIN code'),
  landAreaAcres: z.number().positive().max(1000).describe('Land area in acres'),
  sugarcaneVariety: z.string().min(2).max(80).describe('Sugarcane variety (e.g., Co-86032)'),
  cropSeasonLabel: z.string().min(2).max(60).optional().describe('Crop season label (e.g., 2026-27)'),
  notes: z.string().max(500).optional().describe('Optional notes'),
};

export const updateFarmerSchema = {
  farmerId: z.string().min(1).max(60).describe('Farmer UUID or Farmer Code (e.g., KPG-F-001)'),
  fullName: z.string().min(2).max(140).optional(),
  fatherName: z.string().min(2).max(140).optional(),
  mobileNumber: z.string().regex(/^[0-9+\-\s]{10,15}$/).optional(),
  address: z.string().min(3).max(300).optional(),
  villageName: z.string().min(2).max(100).optional(),
  pinCode: z.string().regex(/^\d{6}$/).optional(),
  landAreaAcres: z.number().positive().max(1000).optional(),
  sugarcaneVariety: z.string().min(2).max(80).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).optional(),
  notes: z.string().max(500).optional(),
};

export const getFarmerSupplyHistorySchema = {
  farmerIdentifier: z.string().min(1).max(120).describe('Farmer UUID, farmer code, or full/partial name'),
  season: z.string().max(60).optional().describe('Optional crop season filter (e.g., 2026-27)'),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Start date (YYYY-MM-DD)'),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('End date (YYYY-MM-DD)'),
};

export const getTotalSugarcaneSupplySchema = {
  season: z.string().max(60).optional().describe('Optional crop season filter (e.g., 2026-27)'),
  village: z.string().max(100).optional().describe('Optional village filter'),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Start date (YYYY-MM-DD)'),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('End date (YYYY-MM-DD)'),
};

export const getWeighmentRecordsSchema = {
  farmerIdentifier: z.string().max(120).optional().describe('Optional farmer UUID, code, or name'),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Start date (YYYY-MM-DD)'),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('End date (YYYY-MM-DD)'),
  limit: z.number().int().min(1).max(100).default(25),
};

export const getFarmerPaymentHistorySchema = {
  farmerIdentifier: z.string().min(1).max(120).describe('Farmer UUID, farmer code, or full/partial name'),
};

export const getPendingPaymentsSchema = {
  village: z.string().max(100).optional().describe('Optional village filter'),
  minAmount: z.number().min(0).optional().describe('Optional minimum remaining balance in INR'),
};

export const getTotalFactoryPaymentsSchema = {
  season: z.string().max(60).optional().describe('Optional crop season filter (e.g., 2026-27)'),
};

export const getTopSugarcaneSuppliersSchema = {
  limit: z.number().int().min(1).max(50).default(5).describe('Number of top suppliers to return'),
  season: z.string().max(60).optional().describe('Optional crop season filter (e.g., 2026-27)'),
};

export const generateFarmerReportSchema = {
  farmerIdentifier: z.string().max(120).optional().describe('Optional specific farmer UUID, code, or name'),
  reportType: z.enum(['FARMER_SUMMARY', 'MONTHLY_SUPPLY', 'PAYMENT_SUMMARY', 'VILLAGE_SUMMARY']).default('MONTHLY_SUPPLY'),
  season: z.string().max(60).optional().describe('Optional crop season label'),
};

export const getDashboardStatisticsSchema = {
  season: z.string().max(60).optional().describe('Optional crop season label (defaults to active season)'),
};

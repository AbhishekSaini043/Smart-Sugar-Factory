export type RoleName =
  | 'SUPER_ADMIN'
  | 'FACTORY_ADMIN'
  | 'EMPLOYEE'
  | 'ACCOUNTS_MANAGER'
  | 'DATA_ENTRY_OPERATOR';

export interface UserProfile {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone?: string | null;
  role: RoleName;
  roleDisplayName?: string;
  permissions: string[];
  assignedModules: string[];
  isActive?: boolean;
  lastLoginAt?: string | null;
}

export interface Farmer {
  id: string;
  farmerCode: string;
  fullName: string;
  fatherName: string;
  mobileNumber: string;
  address: string;
  villageId?: string | null;
  villageName: string;
  taluka: string;
  district: string;
  state: string;
  pinCode: string;
  aadhaarMasked?: string | null;
  bankAccountMasked?: string | null;
  bankName?: string | null;
  bankIfsc?: string | null;
  landAreaAcres: number;
  sugarcaneVariety: string;
  cropSeasonId?: string | null;
  cropSeasonLabel: string;
  registrationDate: string;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  notes?: string | null;
}

export interface SupplyRecord {
  id: string;
  supplyCode: string;
  farmerId: string;
  farmerCode?: string;
  farmerName?: string;
  villageName?: string;
  seasonLabel: string;
  deliveryDate: string;
  vehicleNumber: string;
  sugarcaneVariety: string;
  netWeightTonnes: number;
  qualityGrade: 'A' | 'B' | 'C';
  brixPercent?: number | null;
  receiptNumber: string;
  notes?: string | null;
}

export interface WeighmentRecord {
  id: string;
  weighmentCode: string;
  farmerId: string;
  farmerCode?: string;
  farmerName?: string;
  villageName?: string;
  deliveryId?: string | null;
  supplyCode?: string | null;
  vehicleNumber: string;
  grossWeightTonnes: number;
  tareWeightTonnes: number;
  netWeightTonnes: number;
  weighmentDate: string;
  weighbridgeRef: string;
  notes?: string | null;
}

export interface PaymentTransaction {
  id: string;
  transactionType: 'ADVANCE' | 'INSTALLMENT' | 'FINAL_SETTLEMENT' | 'ADJUSTMENT';
  amount: number;
  paymentMode: string;
  referenceNumber: string;
  transactionDate: string;
  remarks?: string | null;
}

export interface PaymentRecord {
  id: string;
  paymentCode: string;
  farmerId: string;
  farmerCode?: string;
  farmerName?: string;
  villageName?: string;
  seasonCode?: string | null;
  sugarcaneQuantity: number;
  ratePerTonne: number;
  totalPayable: number;
  previousOutstanding: number;
  advancePayment: number;
  amountPaid: number;
  remainingBalance: number;
  paymentDate: string;
  paymentReference?: string | null;
  paymentStatus: 'PENDING' | 'PARTIAL' | 'PAID' | 'OVERDUE';
  notes?: string | null;
  transactions?: PaymentTransaction[];
}

export interface FarmerLand {
  id: string;
  farmerId: string;
  farmerCode?: string;
  farmerName?: string;
  villageName?: string;
  cropSeasonId?: string | null;
  seasonCode?: string | null;
  surveyNumber: string;
  areaAcres: number;
  soilType: string;
  irrigationType: string;
  sugarcaneVariety: string;
  plantationDate?: string | null;
  expectedHarvestDate?: string | null;
  status: 'ACTIVE' | 'FALLOW' | 'HARVESTED';
  notes?: string | null;
}

export interface CropSeason {
  id: string;
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  baseRatePerTonne: number;
  status: 'UPCOMING' | 'ACTIVE' | 'CLOSED';
}

export interface FactorySettings {
  id?: string;
  factoryName: string;
  factoryCode: string;
  defaultTaluka: string;
  defaultDistrict: string;
  defaultState: string;
  defaultPinCode: string;
  country: string;
  currency: string;
  timezone: string;
  weightUnit: string;
  landUnit: string;
  defaultRatePerTonne: number;
  contactPhone?: string | null;
  contactEmail?: string | null;
}

export interface Village {
  id: string;
  name: string;
  taluka: string;
  district: string;
  state: string;
  pinCode: string;
  isActive: boolean;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

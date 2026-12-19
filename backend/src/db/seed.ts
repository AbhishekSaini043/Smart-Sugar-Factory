import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Prisma, PrismaClient, type RoleName } from '@prisma/client';
import { encryptSensitive } from '../utils/crypto.js';
import { calculatePaymentAmounts, calculateWeighmentNetWeight } from '../utils/calculations.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const prisma = new PrismaClient();

const PERMISSIONS: Array<{ code: string; module: string; action: string; description: string }> = [
  { code: 'dashboard:read', module: 'dashboard', action: 'read', description: 'View dashboard statistics and charts' },
  { code: 'ai:use', module: 'ai', action: 'use', description: 'Use AI Assistant with authorized MCP tools' },
  { code: 'farmers:read', module: 'farmers', action: 'read', description: 'View and search farmer profiles' },
  { code: 'farmers:write', module: 'farmers', action: 'write', description: 'Create and update farmer records' },
  { code: 'farmers:delete', module: 'farmers', action: 'delete', description: 'Soft-delete farmer records' },
  { code: 'supply:read', module: 'supply', action: 'read', description: 'View sugarcane delivery records' },
  { code: 'supply:write', module: 'supply', action: 'write', description: 'Create and edit sugarcane deliveries' },
  { code: 'supply:delete', module: 'supply', action: 'delete', description: 'Archive sugarcane deliveries' },
  { code: 'weighment:read', module: 'weighment', action: 'read', description: 'View weighbridge records' },
  { code: 'weighment:write', module: 'weighment', action: 'write', description: 'Create weighbridge records' },
  { code: 'weighment:delete', module: 'weighment', action: 'delete', description: 'Delete weighbridge records' },
  { code: 'payments:read', module: 'payments', action: 'read', description: 'View farmer payment ledgers' },
  { code: 'payments:write', module: 'payments', action: 'write', description: 'Create payments and record disbursements' },
  { code: 'lands:read', module: 'lands', action: 'read', description: 'View farmer land and crop seasons' },
  { code: 'lands:write', module: 'lands', action: 'write', description: 'Manage farmer land plots' },
  { code: 'reports:read', module: 'reports', action: 'read', description: 'View and export factory reports' },
  { code: 'users:read', module: 'users', action: 'read', description: 'View factory employees and roles' },
  { code: 'users:write', module: 'users', action: 'write', description: 'Create and manage employee accounts' },
  { code: 'settings:write', module: 'settings', action: 'write', description: 'Update factory settings, villages, and seasons' },
  { code: 'audit:read', module: 'audit', action: 'read', description: 'View system and AI audit logs' },
];

const ROLE_DEFS: Array<{
  name: RoleName;
  displayName: string;
  description: string;
  permissions: string[];
}> = [
  {
    name: 'SUPER_ADMIN',
    displayName: 'Super Admin',
    description: 'Full application access including users, roles, settings, and audit logs.',
    permissions: PERMISSIONS.map((p) => p.code),
  },
  {
    name: 'FACTORY_ADMIN',
    displayName: 'Factory Admin',
    description: 'Manage farmers, sugarcane deliveries, weighments, lands, and view reports.',
    permissions: [
      'dashboard:read', 'ai:use', 'farmers:read', 'farmers:write', 'farmers:delete',
      'supply:read', 'supply:write', 'supply:delete', 'weighment:read', 'weighment:write',
      'payments:read', 'lands:read', 'lands:write', 'reports:read', 'audit:read',
    ],
  },
  {
    name: 'ACCOUNTS_MANAGER',
    displayName: 'Accounts Manager',
    description: 'Manage farmer payments, disbursements, and financial reports.',
    permissions: [
      'dashboard:read', 'ai:use', 'farmers:read', 'supply:read', 'weighment:read',
      'payments:read', 'payments:write', 'reports:read',
    ],
  },
  {
    name: 'DATA_ENTRY_OPERATOR',
    displayName: 'Data Entry Operator',
    description: 'Register farmers and record sugarcane deliveries and weighments.',
    permissions: [
      'dashboard:read', 'ai:use', 'farmers:read', 'farmers:write',
      'supply:read', 'supply:write', 'weighment:read', 'weighment:write', 'lands:read',
    ],
  },
  {
    name: 'EMPLOYEE',
    displayName: 'Employee',
    description: 'Read-only access to assigned operational modules.',
    permissions: ['dashboard:read', 'ai:use', 'farmers:read', 'supply:read', 'weighment:read', 'lands:read'],
  },
];

// 10 realistic, completely FICTIONAL sample farmers sorted strictly alphabetically
const SAMPLE_FARMERS = [
  {
    farmerCode: 'KPG-F-001',
    fullName: 'Ajay Bhosale',
    fatherName: 'Suresh Bhosale',
    mobileNumber: '9800000101',
    address: 'Plot 12, Shinde Vasti, Kopargaon',
    villageName: 'Kopargaon',
    pinCode: '423601',
    fakeAadhaar: '000000000101',
    fakeBank: '0000100001001',
    bankName: 'Sample Sahakari Bank',
    bankIfsc: 'SAMP0001001',
    landAreaAcres: '6.50',
    sugarcaneVariety: 'Co-86032',
    registrationDate: '2026-01-10',
    deliveries: [
      { date: '2026-10-20', vehicle: 'MH-17-T-1101', gross: 24.5, tare: 8.2, grade: 'A' as const, brix: 21.4 },
      { date: '2026-11-18', vehicle: 'MH-17-T-1101', gross: 26.8, tare: 8.3, grade: 'A' as const, brix: 21.8 },
    ],
    advance: 35000,
    paid: 40000,
    prevOut: 0,
  },
  {
    farmerCode: 'KPG-F-002',
    fullName: 'Amit Jadhav',
    fatherName: 'Ramesh Jadhav',
    mobileNumber: '9800000102',
    address: 'Near Canal Road, Sanvatsar',
    villageName: 'Sanvatsar',
    pinCode: '423601',
    fakeAadhaar: '000000000102',
    fakeBank: '0000100001002',
    bankName: 'Sample Sahakari Bank',
    bankIfsc: 'SAMP0001001',
    landAreaAcres: '4.25',
    sugarcaneVariety: 'CoM-0265',
    registrationDate: '2026-01-18',
    deliveries: [
      { date: '2026-10-25', vehicle: 'MH-17-T-1102', gross: 21.2, tare: 7.5, grade: 'B' as const, brix: 19.6 },
    ],
    advance: 15000,
    paid: 28155,
    prevOut: 0,
  },
  {
    farmerCode: 'KPG-F-003',
    fullName: 'Anil Shinde',
    fatherName: 'Prakash Shinde',
    mobileNumber: '9800000103',
    address: 'Main Road, Pohegaon',
    villageName: 'Pohegaon',
    pinCode: '423605',
    fakeAadhaar: '000000000103',
    fakeBank: '0000100001003',
    bankName: 'Sample Gramin Bank',
    bankIfsc: 'SAMP0001002',
    landAreaAcres: '8.00',
    sugarcaneVariety: 'Co-86032',
    registrationDate: '2026-02-02',
    deliveries: [
      { date: '2026-10-28', vehicle: 'MH-17-T-1103', gross: 28.4, tare: 8.6, grade: 'A' as const, brix: 22.1 },
      { date: '2026-11-24', vehicle: 'MH-17-T-1103', gross: 27.9, tare: 8.5, grade: 'A' as const, brix: 21.9 },
      { date: '2026-12-10', vehicle: 'MH-17-T-1103', gross: 25.6, tare: 8.4, grade: 'A' as const, brix: 21.5 },
    ],
    advance: 50000,
    paid: 60000,
    prevOut: 12000,
  },
  {
    farmerCode: 'KPG-F-004',
    fullName: 'Ganesh Patil',
    fatherName: 'Vasant Patil',
    mobileNumber: '9800000104',
    address: 'Godavari Bank Lane, Puntamba',
    villageName: 'Puntamba',
    pinCode: '413707',
    fakeAadhaar: '000000000104',
    fakeBank: '0000100001004',
    bankName: 'Sample Sahakari Bank',
    bankIfsc: 'SAMP0001001',
    landAreaAcres: '7.20',
    sugarcaneVariety: 'CoVSI-9805',
    registrationDate: '2026-02-15',
    deliveries: [
      { date: '2026-11-04', vehicle: 'MH-17-T-1104', gross: 26.5, tare: 8.0, grade: 'A' as const, brix: 20.9 },
      { date: '2026-12-03', vehicle: 'MH-17-T-1104', gross: 24.8, tare: 7.9, grade: 'A' as const, brix: 21.2 },
    ],
    advance: 25000,
    paid: 30000,
    prevOut: 0,
  },
  {
    farmerCode: 'KPG-F-005',
    fullName: 'Kiran Pawar',
    fatherName: 'Dattatray Pawar',
    mobileNumber: '9800000105',
    address: 'Sugar Mill Road, Kokamthan',
    villageName: 'Kokamthan',
    pinCode: '423601',
    fakeAadhaar: '000000000105',
    fakeBank: '0000100001005',
    bankName: 'Sample State Bank',
    bankIfsc: 'SAMP0001003',
    landAreaAcres: '3.75',
    sugarcaneVariety: 'Co-86032',
    registrationDate: '2026-03-01',
    deliveries: [
      { date: '2026-11-11', vehicle: 'MH-17-T-1105', gross: 19.6, tare: 7.1, grade: 'B' as const, brix: 19.8 },
    ],
    advance: 10000,
    paid: 10000,
    prevOut: 0,
  },
  {
    farmerCode: 'KPG-F-006',
    fullName: 'Mahesh More',
    fatherName: 'Ashok More',
    mobileNumber: '9800000106',
    address: 'East Colony, Suregaon',
    villageName: 'Suregaon',
    pinCode: '423603',
    fakeAadhaar: '000000000106',
    fakeBank: '0000100001006',
    bankName: 'Sample Gramin Bank',
    bankIfsc: 'SAMP0001002',
    landAreaAcres: '5.50',
    sugarcaneVariety: 'CoM-0265',
    registrationDate: '2026-03-12',
    deliveries: [
      { date: '2026-11-14', vehicle: 'MH-17-T-1106', gross: 23.4, tare: 7.8, grade: 'A' as const, brix: 20.5 },
      { date: '2026-12-08', vehicle: 'MH-17-T-1106', gross: 22.9, tare: 7.7, grade: 'B' as const, brix: 20.1 },
    ],
    advance: 20000,
    paid: 77020,
    prevOut: 0,
  },
  {
    farmerCode: 'KPG-F-007',
    fullName: 'Nitin Gaikwad',
    fatherName: 'Balasaheb Gaikwad',
    mobileNumber: '9800000107',
    address: 'Manjari Phata, Kopargaon',
    villageName: 'Manjari',
    pinCode: '423601',
    fakeAadhaar: '000000000107',
    fakeBank: '0000100001007',
    bankName: 'Sample Sahakari Bank',
    bankIfsc: 'SAMP0001001',
    landAreaAcres: '9.00',
    sugarcaneVariety: 'Co-86032',
    registrationDate: '2026-04-04',
    deliveries: [
      { date: '2026-10-30', vehicle: 'MH-17-T-1107', gross: 31.2, tare: 9.0, grade: 'A' as const, brix: 22.4 },
      { date: '2026-11-28', vehicle: 'MH-17-T-1107', gross: 29.8, tare: 8.9, grade: 'A' as const, brix: 22.0 },
    ],
    advance: 40000,
    paid: 50000,
    prevOut: 5000,
  },
  {
    farmerCode: 'KPG-F-008',
    fullName: 'Prakash Wagh',
    fatherName: 'Subhash Wagh',
    mobileNumber: '9800000108',
    address: 'Station Road, Kolpewadi',
    villageName: 'Kolpewadi',
    pinCode: '423602',
    fakeAadhaar: '000000000108',
    fakeBank: '0000100001008',
    bankName: 'Sample State Bank',
    bankIfsc: 'SAMP0001003',
    landAreaAcres: '4.80',
    sugarcaneVariety: 'MS-10001',
    registrationDate: '2026-05-09',
    deliveries: [
      { date: '2026-11-20', vehicle: 'MH-17-T-1108', gross: 22.0, tare: 7.4, grade: 'A' as const, brix: 21.0 },
    ],
    advance: 0,
    paid: 0,
    prevOut: 0,
  },
  {
    farmerCode: 'KPG-F-009',
    fullName: 'Rahul Deshmukh',
    fatherName: 'Sanjay Deshmukh',
    mobileNumber: '9800000109',
    address: 'Kopargaon-Shirdi Road, Velapur',
    villageName: 'Velapur',
    pinCode: '423604',
    fakeAadhaar: '000000000109',
    fakeBank: '0000100001009',
    bankName: 'Sample Sahakari Bank',
    bankIfsc: 'SAMP0001001',
    landAreaAcres: '11.40',
    sugarcaneVariety: 'Co-86032',
    registrationDate: '2026-06-21',
    deliveries: [
      { date: '2026-10-18', vehicle: 'MH-17-T-1109', gross: 34.5, tare: 9.2, grade: 'A' as const, brix: 22.8 },
      { date: '2026-11-16', vehicle: 'MH-17-T-1109', gross: 33.8, tare: 9.1, grade: 'A' as const, brix: 22.5 },
      { date: '2026-12-12', vehicle: 'MH-17-T-1109', gross: 35.1, tare: 9.3, grade: 'A' as const, brix: 22.7 },
    ],
    advance: 60000,
    paid: 90000,
    prevOut: 0,
  },
  {
    farmerCode: 'KPG-F-010',
    fullName: 'Sunil Chavan',
    fatherName: 'Vijay Chavan',
    mobileNumber: '9800000110',
    address: 'Chas Gavthan, Kopargaon',
    villageName: 'Chas',
    pinCode: '423601',
    fakeAadhaar: '000000000110',
    fakeBank: '0000100001010',
    bankName: 'Sample Gramin Bank',
    bankIfsc: 'SAMP0001002',
    landAreaAcres: '5.10',
    sugarcaneVariety: 'CoVSI-9805',
    registrationDate: '2026-12-05',
    deliveries: [
      { date: '2026-12-14', vehicle: 'MH-17-T-1110', gross: 24.0, tare: 7.8, grade: 'A' as const, brix: 21.1 },
    ],
    advance: 15000,
    paid: 10000,
    prevOut: 0,
  },
];

async function main() {
  console.log('Seeding Smart Sugar Factory database...');

  // 1. Permissions
  const permissionMap = new Map<string, string>();
  for (const p of PERMISSIONS) {
    const record = await prisma.permission.upsert({
      where: { code: p.code },
      update: { description: p.description, module: p.module, action: p.action },
      create: p,
    });
    permissionMap.set(p.code, record.id);
  }

  // 2. Roles & RolePermissions
  const roleMap = new Map<RoleName, string>();
  for (const r of ROLE_DEFS) {
    const role = await prisma.role.upsert({
      where: { name: r.name },
      update: { displayName: r.displayName, description: r.description },
      create: { name: r.name, displayName: r.displayName, description: r.description },
    });
    roleMap.set(r.name, role.id);

    for (const permCode of r.permissions) {
      const permId = permissionMap.get(permCode);
      if (!permId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
        update: {},
        create: { roleId: role.id, permissionId: permId },
      });
    }
  }

  // 3. Factory Settings
  await prisma.factorySettings.upsert({
    where: { factoryCode: 'KSSSF-001' },
    update: {},
    create: {
      factoryName: 'Kopargaon Sahakari Smart Sugar Factory',
      factoryCode: 'KSSSF-001',
      defaultTaluka: 'Kopargaon',
      defaultDistrict: 'Ahilyanagar',
      defaultState: 'Maharashtra',
      defaultPinCode: '423601',
      country: 'India',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      weightUnit: 'tonne',
      landUnit: 'acre',
      defaultRatePerTonne: new Prisma.Decimal('3150.00'),
      contactPhone: '+91-2423-000100',
      contactEmail: 'office@kopargaonsugar.example',
    },
  });

  // 4. Villages around Kopargaon Taluka
  const villageSeeds = [
    { name: 'Kopargaon', pinCode: '423601' },
    { name: 'Sanvatsar', pinCode: '423601' },
    { name: 'Pohegaon', pinCode: '423605' },
    { name: 'Puntamba', pinCode: '413707' },
    { name: 'Kokamthan', pinCode: '423601' },
    { name: 'Suregaon', pinCode: '423603' },
    { name: 'Manjari', pinCode: '423601' },
    { name: 'Kolpewadi', pinCode: '423602' },
    { name: 'Velapur', pinCode: '423604' },
    { name: 'Chas', pinCode: '423601' },
  ];
  const villageMap = new Map<string, string>();
  for (const v of villageSeeds) {
    const rec = await prisma.village.upsert({
      where: {
        name_taluka_district: {
          name: v.name,
          taluka: 'Kopargaon',
          district: 'Ahilyanagar',
        },
      },
      update: { pinCode: v.pinCode },
      create: {
        name: v.name,
        taluka: 'Kopargaon',
        district: 'Ahilyanagar',
        state: 'Maharashtra',
        pinCode: v.pinCode,
      },
    });
    villageMap.set(v.name, rec.id);
  }

  // 5. Crop Seasons
  await prisma.cropSeason.upsert({
    where: { code: '2025-26' },
    update: {},
    create: {
      code: '2025-26',
      name: 'Crushing Season 2025-26',
      startDate: new Date('2025-11-01'),
      endDate: new Date('2026-04-30'),
      baseRatePerTonne: new Prisma.Decimal('3050.00'),
      status: 'CLOSED',
    },
  });

  const activeSeason = await prisma.cropSeason.upsert({
    where: { code: '2026-27' },
    update: {},
    create: {
      code: '2026-27',
      name: 'Crushing Season 2026-27',
      startDate: new Date('2026-10-15'),
      endDate: new Date('2027-04-30'),
      baseRatePerTonne: new Prisma.Decimal('3150.00'),
      status: 'ACTIVE',
    },
  });

  // 6. Seed Users (one per role; passwords come from env vars or safe dev defaults)
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@kopargaonsugar.example').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@Kopargaon2026!';
  const samplePassword = process.env.SEED_SAMPLE_USER_PASSWORD || 'SugarFactory@2026!';

  const userSeeds: Array<{ code: string; name: string; email: string; password: string; role: RoleName; modules: string[] }> = [
    { code: 'EMP-001', name: 'Rajendra Kulkarni', email: adminEmail, password: adminPassword, role: 'SUPER_ADMIN', modules: ['all'] },
    { code: 'EMP-002', name: 'Sandeep Joshi', email: 'factory.admin@kopargaonsugar.example', password: samplePassword, role: 'FACTORY_ADMIN', modules: ['farmers', 'supply', 'weighment', 'lands', 'reports'] },
    { code: 'EMP-003', name: 'Meera Deshpande', email: 'accounts@kopargaonsugar.example', password: samplePassword, role: 'ACCOUNTS_MANAGER', modules: ['payments', 'reports', 'farmers'] },
    { code: 'EMP-004', name: 'Vikas Pawar', email: 'operator@kopargaonsugar.example', password: samplePassword, role: 'DATA_ENTRY_OPERATOR', modules: ['farmers', 'supply', 'weighment'] },
    { code: 'EMP-005', name: 'Pooja Kale', email: 'employee@kopargaonsugar.example', password: samplePassword, role: 'EMPLOYEE', modules: ['dashboard', 'farmers', 'supply'] },
  ];

  let adminUserId: string | null = null;
  for (const u of userSeeds) {
    const hash = await bcrypt.hash(u.password, 12);
    const created = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        employeeCode: u.code,
        fullName: u.name,
        email: u.email,
        passwordHash: hash,
        phone: '+91-2423-000101',
        roleId: roleMap.get(u.role)!,
        assignedModules: u.modules,
        isActive: true,
      },
    });
    if (u.role === 'SUPER_ADMIN') adminUserId = created.id;
  }

  // 7. Seed 10 Alphabetical Sample Farmers + Land + Deliveries + Weighments + Payments
  let deliveryCounter = 0;
  let paymentCounter = 0;

  for (const f of SAMPLE_FARMERS) {
    const villageId = villageMap.get(f.villageName) ?? null;

    const farmer = await prisma.farmer.upsert({
      where: { farmerCode: f.farmerCode },
      update: {},
      create: {
        farmerCode: f.farmerCode,
        fullName: f.fullName,
        fatherName: f.fatherName,
        mobileNumber: f.mobileNumber,
        address: f.address,
        villageId,
        villageName: f.villageName,
        taluka: 'Kopargaon',
        district: 'Ahilyanagar',
        state: 'Maharashtra',
        pinCode: f.pinCode,
        aadhaarEncrypted: encryptSensitive(f.fakeAadhaar),
        aadhaarLast4: f.fakeAadhaar.slice(-4),
        bankAccountEncrypted: encryptSensitive(f.fakeBank),
        bankAccountLast4: f.fakeBank.slice(-4),
        bankName: f.bankName,
        bankIfsc: f.bankIfsc,
        landAreaAcres: new Prisma.Decimal(f.landAreaAcres),
        sugarcaneVariety: f.sugarcaneVariety,
        cropSeasonId: activeSeason.id,
        cropSeasonLabel: activeSeason.code,
        registrationDate: new Date(f.registrationDate),
        status: 'ACTIVE',
        notes: 'Synthetic sample farmer record for Kopargaon Taluka.',
      },
    });

    // Land plot
    await prisma.farmerLand.upsert({
      where: { farmerId_surveyNumber: { farmerId: farmer.id, surveyNumber: `GAT-${f.farmerCode.slice(-3)}` } },
      update: {},
      create: {
        farmerId: farmer.id,
        villageId,
        cropSeasonId: activeSeason.id,
        surveyNumber: `GAT-${f.farmerCode.slice(-3)}`,
        areaAcres: new Prisma.Decimal(f.landAreaAcres),
        soilType: 'Medium Black (Regur)',
        irrigationType: 'Drip Irrigation',
        sugarcaneVariety: f.sugarcaneVariety,
        plantationDate: new Date('2025-11-15'),
        expectedHarvestDate: new Date('2026-12-20'),
        status: 'ACTIVE',
      },
    });

    // Sample document metadata
    const existingDoc = await prisma.farmerDocument.findFirst({ where: { farmerId: farmer.id } });
    if (!existingDoc) {
      await prisma.farmerDocument.create({
        data: {
          farmerId: farmer.id,
          docType: '7/12 Land Extract (Sample)',
          docName: `${f.farmerCode}_7_12_sample.pdf`,
          storageKey: `synthetic/docs/${f.farmerCode}_7_12_sample.pdf`,
          notes: 'Synthetic document placeholder for demo profile.',
          uploadedById: adminUserId,
        },
      });
    }

    // Deliveries & Weighments
    let totalTonnesForPayment = new Prisma.Decimal(0);
    for (const d of f.deliveries) {
      deliveryCounter += 1;
      const weights = calculateWeighmentNetWeight(d.gross, d.tare);
      totalTonnesForPayment = totalTonnesForPayment.plus(weights.net);

      const supplyCode = `SUP-${String(deliveryCounter).padStart(4, '0')}`;
      const receiptNumber = `RCP-2026-${String(deliveryCounter).padStart(4, '0')}`;
      const weighmentCode = `WGM-${String(deliveryCounter).padStart(4, '0')}`;

      const delivery = await prisma.sugarcaneDelivery.upsert({
        where: { supplyCode },
        update: {},
        create: {
          supplyCode,
          farmerId: farmer.id,
          cropSeasonId: activeSeason.id,
          seasonLabel: activeSeason.code,
          deliveryDate: new Date(d.date),
          vehicleNumber: d.vehicle,
          sugarcaneVariety: f.sugarcaneVariety,
          netWeightTonnes: weights.net,
          qualityGrade: d.grade,
          brixPercent: new Prisma.Decimal(d.brix.toFixed(2)),
          receiptNumber,
          recordedById: adminUserId,
        },
      });

      await prisma.weighmentRecord.upsert({
        where: { weighmentCode },
        update: {},
        create: {
          weighmentCode,
          farmerId: farmer.id,
          deliveryId: delivery.id,
          vehicleNumber: d.vehicle,
          grossWeightTonnes: weights.gross,
          tareWeightTonnes: weights.tare,
          netWeightTonnes: weights.net,
          weighmentDate: new Date(`${d.date}T10:30:00+05:30`),
          weighbridgeRef: `WB-KPG-0${(deliveryCounter % 2) + 1}`,
          recordedById: adminUserId,
        },
      });
    }

    // Payment ledger for farmer
    paymentCounter += 1;
    const paymentCode = `PAY-${String(paymentCounter).padStart(4, '0')}`;
    const existingPayment = await prisma.payment.findUnique({ where: { paymentCode } });
    if (!existingPayment) {
      const lastDate = f.deliveries[f.deliveries.length - 1].date;
      const calc = calculatePaymentAmounts({
        sugarcaneQuantity: totalTonnesForPayment,
        ratePerTonne: activeSeason.baseRatePerTonne,
        previousOutstanding: f.prevOut,
        advancePayment: f.advance,
        amountPaid: f.paid,
      });

      const payment = await prisma.payment.create({
        data: {
          paymentCode,
          farmerId: farmer.id,
          cropSeasonId: activeSeason.id,
          sugarcaneQuantity: calc.sugarcaneQuantity,
          ratePerTonne: calc.ratePerTonne,
          totalPayable: calc.totalPayable,
          previousOutstanding: calc.previousOutstanding,
          advancePayment: calc.advancePayment,
          amountPaid: calc.amountPaid,
          remainingBalance: calc.remainingBalance,
          paymentDate: new Date(lastDate),
          paymentReference: `NEFT-2026-${String(paymentCounter).padStart(4, '0')}`,
          paymentStatus: calc.paymentStatus,
          createdById: adminUserId,
        },
      });

      if (calc.advancePayment.gt(0)) {
        await prisma.paymentTransaction.create({
          data: {
            paymentId: payment.id,
            farmerId: farmer.id,
            transactionType: 'ADVANCE',
            amount: calc.advancePayment,
            paymentMode: 'NEFT',
            referenceNumber: `ADV-2026-${String(paymentCounter).padStart(4, '0')}`,
            transactionDate: new Date(`${lastDate}T11:00:00+05:30`),
            remarks: 'Seasonal crop advance payment',
            recordedById: adminUserId,
          },
        });
      }
      if (calc.amountPaid.gt(0)) {
        await prisma.paymentTransaction.create({
          data: {
            paymentId: payment.id,
            farmerId: farmer.id,
            transactionType: calc.remainingBalance.lte(0) ? 'FINAL_SETTLEMENT' : 'INSTALLMENT',
            amount: calc.amountPaid,
            paymentMode: 'NEFT',
            referenceNumber: `PAYTXN-2026-${String(paymentCounter).padStart(4, '0')}`,
            transactionDate: new Date(`${lastDate}T15:30:00+05:30`),
            remarks: 'Bank transfer payout against crushing bill',
            recordedById: adminUserId,
          },
        });
      }
    }
  }

  console.log('Seed complete!');
  console.log(`Super Admin login email: ${adminEmail}`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

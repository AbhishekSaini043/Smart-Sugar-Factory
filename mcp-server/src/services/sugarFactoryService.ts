import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import type { McpUserContext } from '../types/context.js';
import { assertToolPermission } from './authorization.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function maskLast4(last4: string | null | undefined): string | null {
  if (!last4) return null;
  return `XXXX-XXXX-${last4}`;
}

function dec(val: Prisma.Decimal | number | string | null | undefined): number {
  if (val === null || val === undefined) return 0;
  return Number(new Prisma.Decimal(val).toFixed(3));
}

function money(val: Prisma.Decimal | number | string | null | undefined): string {
  if (val === null || val === undefined) return '0.00';
  return new Prisma.Decimal(val).toFixed(2);
}

function formatFarmerSummary(f: {
  id: string;
  farmerCode: string;
  fullName: string;
  fatherName: string;
  mobileNumber: string;
  address: string;
  villageName: string;
  taluka: string;
  district: string;
  state: string;
  pinCode: string;
  aadhaarLast4: string | null;
  bankAccountLast4: string | null;
  bankName: string | null;
  landAreaAcres: Prisma.Decimal;
  sugarcaneVariety: string;
  cropSeasonLabel: string;
  registrationDate: Date;
  status: string;
}) {
  return {
    id: f.id,
    farmerCode: f.farmerCode,
    fullName: f.fullName,
    fatherName: f.fatherName,
    mobileNumber: f.mobileNumber,
    address: f.address,
    village: f.villageName,
    taluka: f.taluka,
    district: f.district,
    state: f.state,
    pinCode: f.pinCode,
    aadhaarMasked: maskLast4(f.aadhaarLast4),
    bankAccountMasked: maskLast4(f.bankAccountLast4),
    bankName: f.bankName,
    landAreaAcres: new Prisma.Decimal(f.landAreaAcres).toFixed(2),
    sugarcaneVariety: f.sugarcaneVariety,
    cropSeason: f.cropSeasonLabel,
    registrationDate: f.registrationDate.toISOString().slice(0, 10),
    status: f.status,
  };
}

async function resolveFarmer(identifier: string) {
  const trimmed = identifier.trim();
  if (UUID_REGEX.test(trimmed)) {
    return prisma.farmer.findFirst({ where: { id: trimmed, deletedAt: null } });
  }
  const byCode = await prisma.farmer.findFirst({
    where: { farmerCode: { equals: trimmed, mode: 'insensitive' }, deletedAt: null },
  });
  if (byCode) return byCode;

  return prisma.farmer.findFirst({
    where: { fullName: { contains: trimmed, mode: 'insensitive' }, deletedAt: null },
    orderBy: { fullName: 'asc' },
  });
}

async function writeAudit(
  user: McpUserContext,
  action: string,
  entityType: string,
  entityId: string | null,
  details?: Record<string, unknown>
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      userId: user.userId,
      userEmail: user.email,
      userRole: user.role,
      actorType: 'AI_AGENT',
      action,
      entityType,
      entityId,
      details: (details ?? {}) as Prisma.InputJsonValue,
      ipAddress: user.ipAddress ?? null,
    },
  });
}

export async function getAllFarmers(
  user: McpUserContext,
  input: { page: number; limit: number; status?: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED'; minLandAcres?: number; sortOrder: 'asc' | 'desc' }
) {
  assertToolPermission(user, 'get_all_farmers');
  const where: Prisma.FarmerWhereInput = { deletedAt: null };
  if (input.status) where.status = input.status;
  if (input.minLandAcres !== undefined) {
    where.landAreaAcres = { gte: new Prisma.Decimal(input.minLandAcres) };
  }

  const [total, farmers] = await Promise.all([
    prisma.farmer.count({ where }),
    prisma.farmer.findMany({
      where,
      orderBy: { fullName: input.sortOrder },
      skip: (input.page - 1) * input.limit,
      take: input.limit,
    }),
  ]);

  return {
    total,
    page: input.page,
    limit: input.limit,
    farmers: farmers.map(formatFarmerSummary),
  };
}

export async function getFarmerById(user: McpUserContext, input: { farmerId: string }) {
  assertToolPermission(user, 'get_farmer_by_id');
  const farmer = await resolveFarmer(input.farmerId);
  if (!farmer) return { found: false, message: `No farmer found matching '${input.farmerId}'.` };

  const [deliveriesAgg, paymentsAgg, lands] = await Promise.all([
    prisma.sugarcaneDelivery.aggregate({
      where: { farmerId: farmer.id, deletedAt: null },
      _sum: { netWeightTonnes: true },
      _count: { id: true },
    }),
    prisma.payment.aggregate({
      where: { farmerId: farmer.id },
      _sum: { totalPayable: true, amountPaid: true, advancePayment: true, remainingBalance: true },
    }),
    prisma.farmerLand.findMany({
      where: { farmerId: farmer.id, deletedAt: null },
      select: { surveyNumber: true, areaAcres: true, soilType: true, irrigationType: true, sugarcaneVariety: true, status: true },
    }),
  ]);

  return {
    found: true,
    farmer: formatFarmerSummary(farmer),
    supplySummary: {
      deliveryCount: deliveriesAgg._count.id,
      totalTonnes: new Prisma.Decimal(deliveriesAgg._sum.netWeightTonnes ?? 0).toFixed(3),
    },
    paymentSummary: {
      currency: 'INR',
      totalPayable: money(paymentsAgg._sum.totalPayable),
      advancePayment: money(paymentsAgg._sum.advancePayment),
      amountPaid: money(paymentsAgg._sum.amountPaid),
      remainingBalance: money(paymentsAgg._sum.remainingBalance),
    },
    landPlots: lands.map((l) => ({ ...l, areaAcres: new Prisma.Decimal(l.areaAcres).toFixed(2) })),
  };
}

export async function searchFarmer(
  user: McpUserContext,
  input: { query: string; minLandAcres?: number; maxLandAcres?: number; sugarcaneVariety?: string }
) {
  assertToolPermission(user, 'search_farmer');
  const q = input.query.trim();
  const where: Prisma.FarmerWhereInput = {
    deletedAt: null,
    OR: [
      { fullName: { contains: q, mode: 'insensitive' } },
      { farmerCode: { contains: q, mode: 'insensitive' } },
      { mobileNumber: { contains: q, mode: 'insensitive' } },
      { villageName: { contains: q, mode: 'insensitive' } },
      { fatherName: { contains: q, mode: 'insensitive' } },
    ],
  };
  if (input.minLandAcres !== undefined || input.maxLandAcres !== undefined) {
    where.landAreaAcres = {
      ...(input.minLandAcres !== undefined ? { gte: new Prisma.Decimal(input.minLandAcres) } : {}),
      ...(input.maxLandAcres !== undefined ? { lte: new Prisma.Decimal(input.maxLandAcres) } : {}),
    };
  }
  if (input.sugarcaneVariety) {
    where.sugarcaneVariety = { contains: input.sugarcaneVariety.trim(), mode: 'insensitive' };
  }

  const farmers = await prisma.farmer.findMany({
    where,
    orderBy: { fullName: 'asc' },
    take: 50,
  });

  return { count: farmers.length, farmers: farmers.map(formatFarmerSummary) };
}

export async function getFarmersByVillage(user: McpUserContext, input: { village: string }) {
  assertToolPermission(user, 'get_farmers_by_village');
  const farmers = await prisma.farmer.findMany({
    where: {
      deletedAt: null,
      villageName: { contains: input.village.trim(), mode: 'insensitive' },
    },
    orderBy: { fullName: 'asc' },
  });

  return {
    villageQuery: input.village,
    count: farmers.length,
    farmers: farmers.map(formatFarmerSummary),
  };
}

export async function createFarmer(
  user: McpUserContext,
  input: {
    fullName: string;
    fatherName: string;
    mobileNumber: string;
    address: string;
    villageName: string;
    taluka?: string;
    district?: string;
    state?: string;
    pinCode: string;
    landAreaAcres: number;
    sugarcaneVariety: string;
    cropSeasonLabel?: string;
    notes?: string;
  }
) {
  assertToolPermission(user, 'create_farmer');

  const [settings, activeSeason, existingCount] = await Promise.all([
    prisma.factorySettings.findFirst(),
    prisma.cropSeason.findFirst({ where: { status: 'ACTIVE' }, orderBy: { startDate: 'desc' } }),
    prisma.farmer.count(),
  ]);

  const taluka = input.taluka ?? settings?.defaultTaluka ?? 'Kopargaon';
  const district = input.district ?? settings?.defaultDistrict ?? 'Ahilyanagar';
  const state = input.state ?? settings?.defaultState ?? 'Maharashtra';
  const cropSeasonLabel = input.cropSeasonLabel ?? activeSeason?.code ?? '2026-27';

  const prefix = taluka.slice(0, 3).toUpperCase();
  const nextNumber = existingCount + 1;
  let farmerCode = `${prefix}-F-${String(nextNumber).padStart(3, '0')}`;
  const collision = await prisma.farmer.findUnique({ where: { farmerCode } });
  if (collision) {
    farmerCode = `${prefix}-F-${Date.now().toString().slice(-5)}`;
  }

  const village = await prisma.village.findFirst({
    where: { name: { equals: input.villageName.trim(), mode: 'insensitive' } },
  });

  const created = await prisma.farmer.create({
    data: {
      farmerCode,
      fullName: input.fullName.trim(),
      fatherName: input.fatherName.trim(),
      mobileNumber: input.mobileNumber.trim(),
      address: input.address.trim(),
      villageId: village?.id ?? null,
      villageName: input.villageName.trim(),
      taluka,
      district,
      state,
      pinCode: input.pinCode.trim(),
      landAreaAcres: new Prisma.Decimal(input.landAreaAcres.toFixed(2)),
      sugarcaneVariety: input.sugarcaneVariety.trim(),
      cropSeasonId: activeSeason?.id ?? null,
      cropSeasonLabel,
      notes: input.notes ?? null,
      status: 'ACTIVE',
    },
  });

  await writeAudit(user, 'MCP_CREATE_FARMER', 'farmer', created.id, {
    farmerCode: created.farmerCode,
    fullName: created.fullName,
    village: created.villageName,
  });

  return { success: true, farmer: formatFarmerSummary(created) };
}

export async function updateFarmer(
  user: McpUserContext,
  input: {
    farmerId: string;
    fullName?: string;
    fatherName?: string;
    mobileNumber?: string;
    address?: string;
    villageName?: string;
    pinCode?: string;
    landAreaAcres?: number;
    sugarcaneVariety?: string;
    status?: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
    notes?: string;
  }
) {
  assertToolPermission(user, 'update_farmer');
  const existing = await resolveFarmer(input.farmerId);
  if (!existing) {
    return { success: false, message: `No farmer found matching '${input.farmerId}'.` };
  }

  const data: Prisma.FarmerUpdateInput = {};
  if (input.fullName !== undefined) data.fullName = input.fullName.trim();
  if (input.fatherName !== undefined) data.fatherName = input.fatherName.trim();
  if (input.mobileNumber !== undefined) data.mobileNumber = input.mobileNumber.trim();
  if (input.address !== undefined) data.address = input.address.trim();
  if (input.villageName !== undefined) data.villageName = input.villageName.trim();
  if (input.pinCode !== undefined) data.pinCode = input.pinCode.trim();
  if (input.landAreaAcres !== undefined) data.landAreaAcres = new Prisma.Decimal(input.landAreaAcres.toFixed(2));
  if (input.sugarcaneVariety !== undefined) data.sugarcaneVariety = input.sugarcaneVariety.trim();
  if (input.status !== undefined) data.status = input.status;
  if (input.notes !== undefined) data.notes = input.notes;

  const updated = await prisma.farmer.update({ where: { id: existing.id }, data });

  await writeAudit(user, 'MCP_UPDATE_FARMER', 'farmer', updated.id, {
    farmerCode: updated.farmerCode,
    updatedFields: Object.keys(data),
  });

  return { success: true, farmer: formatFarmerSummary(updated) };
}

export async function getFarmerSupplyHistory(
  user: McpUserContext,
  input: { farmerIdentifier: string; season?: string; fromDate?: string; toDate?: string }
) {
  assertToolPermission(user, 'get_farmer_supply_history');
  const farmer = await resolveFarmer(input.farmerIdentifier);
  if (!farmer) {
    return { found: false, message: `No farmer found matching '${input.farmerIdentifier}'.` };
  }

  const where: Prisma.SugarcaneDeliveryWhereInput = { farmerId: farmer.id, deletedAt: null };
  if (input.season) where.seasonLabel = input.season;
  if (input.fromDate || input.toDate) {
    where.deliveryDate = {
      ...(input.fromDate ? { gte: new Date(input.fromDate) } : {}),
      ...(input.toDate ? { lte: new Date(input.toDate) } : {}),
    };
  }

  const deliveries = await prisma.sugarcaneDelivery.findMany({
    where,
    orderBy: { deliveryDate: 'desc' },
  });

  const totalTonnes = deliveries.reduce(
    (sum, d) => sum.plus(d.netWeightTonnes),
    new Prisma.Decimal(0)
  );

  return {
    found: true,
    farmer: { id: farmer.id, farmerCode: farmer.farmerCode, fullName: farmer.fullName, village: farmer.villageName },
    deliveryCount: deliveries.length,
    totalWeightTonnes: totalTonnes.toFixed(3),
    deliveries: deliveries.map((d) => ({
      supplyCode: d.supplyCode,
      deliveryDate: d.deliveryDate.toISOString().slice(0, 10),
      vehicleNumber: d.vehicleNumber,
      sugarcaneVariety: d.sugarcaneVariety,
      netWeightTonnes: new Prisma.Decimal(d.netWeightTonnes).toFixed(3),
      season: d.seasonLabel,
      qualityGrade: d.qualityGrade,
      brixPercent: d.brixPercent ? new Prisma.Decimal(d.brixPercent).toFixed(2) : null,
      receiptNumber: d.receiptNumber,
    })),
  };
}

export async function getTotalSugarcaneSupply(
  user: McpUserContext,
  input: { season?: string; village?: string; fromDate?: string; toDate?: string }
) {
  assertToolPermission(user, 'get_total_sugarcane_supply');
  const where: Prisma.SugarcaneDeliveryWhereInput = { deletedAt: null };
  if (input.season) where.seasonLabel = input.season;
  if (input.village) {
    where.farmer = { villageName: { contains: input.village.trim(), mode: 'insensitive' }, deletedAt: null };
  }
  if (input.fromDate || input.toDate) {
    where.deliveryDate = {
      ...(input.fromDate ? { gte: new Date(input.fromDate) } : {}),
      ...(input.toDate ? { lte: new Date(input.toDate) } : {}),
    };
  }

  const agg = await prisma.sugarcaneDelivery.aggregate({
    where,
    _sum: { netWeightTonnes: true },
    _count: { id: true },
    _avg: { netWeightTonnes: true },
  });

  return {
    filters: input,
    totalDeliveries: agg._count.id,
    totalWeightTonnes: new Prisma.Decimal(agg._sum.netWeightTonnes ?? 0).toFixed(3),
    averageDeliveryTonnes: new Prisma.Decimal(agg._avg.netWeightTonnes ?? 0).toFixed(3),
    unit: 'metric tonnes',
  };
}

export async function getWeighmentRecords(
  user: McpUserContext,
  input: { farmerIdentifier?: string; fromDate?: string; toDate?: string; limit: number }
) {
  assertToolPermission(user, 'get_weighment_records');
  const where: Prisma.WeighmentRecordWhereInput = {};
  if (input.farmerIdentifier) {
    const farmer = await resolveFarmer(input.farmerIdentifier);
    if (!farmer) return { count: 0, records: [], message: `No farmer found matching '${input.farmerIdentifier}'.` };
    where.farmerId = farmer.id;
  }
  if (input.fromDate || input.toDate) {
    where.weighmentDate = {
      ...(input.fromDate ? { gte: new Date(input.fromDate) } : {}),
      ...(input.toDate ? { lte: new Date(`${input.toDate}T23:59:59.999Z`) } : {}),
    };
  }

  const records = await prisma.weighmentRecord.findMany({
    where,
    include: { farmer: { select: { farmerCode: true, fullName: true, villageName: true } } },
    orderBy: { weighmentDate: 'desc' },
    take: input.limit,
  });

  return {
    count: records.length,
    records: records.map((r) => ({
      weighmentCode: r.weighmentCode,
      farmerCode: r.farmer.farmerCode,
      farmerName: r.farmer.fullName,
      village: r.farmer.villageName,
      vehicleNumber: r.vehicleNumber,
      grossWeightTonnes: new Prisma.Decimal(r.grossWeightTonnes).toFixed(3),
      tareWeightTonnes: new Prisma.Decimal(r.tareWeightTonnes).toFixed(3),
      netWeightTonnes: new Prisma.Decimal(r.netWeightTonnes).toFixed(3),
      weighmentDate: r.weighmentDate.toISOString(),
      weighbridgeRef: r.weighbridgeRef,
    })),
  };
}

export async function getFarmerPaymentHistory(user: McpUserContext, input: { farmerIdentifier: string }) {
  assertToolPermission(user, 'get_farmer_payment_history');
  const farmer = await resolveFarmer(input.farmerIdentifier);
  if (!farmer) {
    return { found: false, message: `No farmer found matching '${input.farmerIdentifier}'.` };
  }

  const payments = await prisma.payment.findMany({
    where: { farmerId: farmer.id },
    include: { transactions: { orderBy: { transactionDate: 'desc' } } },
    orderBy: { paymentDate: 'desc' },
  });

  const totals = payments.reduce(
    (acc, p) => ({
      totalPayable: acc.totalPayable.plus(p.totalPayable),
      previousOutstanding: acc.previousOutstanding.plus(p.previousOutstanding),
      advancePayment: acc.advancePayment.plus(p.advancePayment),
      amountPaid: acc.amountPaid.plus(p.amountPaid),
      remainingBalance: acc.remainingBalance.plus(p.remainingBalance),
    }),
    {
      totalPayable: new Prisma.Decimal(0),
      previousOutstanding: new Prisma.Decimal(0),
      advancePayment: new Prisma.Decimal(0),
      amountPaid: new Prisma.Decimal(0),
      remainingBalance: new Prisma.Decimal(0),
    }
  );

  await writeAudit(user, 'MCP_READ_FARMER_PAYMENTS', 'payment', farmer.id, { farmerCode: farmer.farmerCode });

  return {
    found: true,
    currency: 'INR',
    farmer: { id: farmer.id, farmerCode: farmer.farmerCode, fullName: farmer.fullName, village: farmer.villageName },
    summary: {
      totalPayable: totals.totalPayable.toFixed(2),
      previousOutstanding: totals.previousOutstanding.toFixed(2),
      advancePayment: totals.advancePayment.toFixed(2),
      amountPaid: totals.amountPaid.toFixed(2),
      remainingBalance: totals.remainingBalance.toFixed(2),
    },
    payments: payments.map((p) => ({
      paymentCode: p.paymentCode,
      paymentDate: p.paymentDate.toISOString().slice(0, 10),
      sugarcaneQuantityTonnes: new Prisma.Decimal(p.sugarcaneQuantity).toFixed(3),
      ratePerTonne: money(p.ratePerTonne),
      totalPayable: money(p.totalPayable),
      previousOutstanding: money(p.previousOutstanding),
      advancePayment: money(p.advancePayment),
      amountPaid: money(p.amountPaid),
      remainingBalance: money(p.remainingBalance),
      paymentStatus: p.paymentStatus,
      paymentReference: p.paymentReference,
      transactions: p.transactions.map((t) => ({
        transactionType: t.transactionType,
        amount: money(t.amount),
        paymentMode: t.paymentMode,
        referenceNumber: t.referenceNumber,
        transactionDate: t.transactionDate.toISOString(),
      })),
    })),
  };
}

export async function getPendingPayments(
  user: McpUserContext,
  input: { village?: string; minAmount?: number }
) {
  assertToolPermission(user, 'get_pending_payments');
  const where: Prisma.PaymentWhereInput = {
    remainingBalance: { gt: new Prisma.Decimal(input.minAmount ?? 0) },
    paymentStatus: { in: ['PENDING', 'PARTIAL', 'OVERDUE'] },
  };
  if (input.village) {
    where.farmer = { villageName: { contains: input.village.trim(), mode: 'insensitive' }, deletedAt: null };
  }

  const payments = await prisma.payment.findMany({
    where,
    include: { farmer: { select: { farmerCode: true, fullName: true, villageName: true, mobileNumber: true } } },
    orderBy: [{ remainingBalance: 'desc' }],
  });

  const totalPending = payments.reduce((sum, p) => sum.plus(p.remainingBalance), new Prisma.Decimal(0));

  return {
    currency: 'INR',
    count: payments.length,
    totalPendingAmount: totalPending.toFixed(2),
    pendingPayments: payments.map((p) => ({
      paymentCode: p.paymentCode,
      farmerCode: p.farmer.farmerCode,
      farmerName: p.farmer.fullName,
      village: p.farmer.villageName,
      mobileNumber: p.farmer.mobileNumber,
      totalPayable: money(p.totalPayable),
      advancePayment: money(p.advancePayment),
      amountPaid: money(p.amountPaid),
      remainingBalance: money(p.remainingBalance),
      paymentStatus: p.paymentStatus,
      paymentDate: p.paymentDate.toISOString().slice(0, 10),
    })),
  };
}

export async function getTotalFactoryPayments(user: McpUserContext, input: { season?: string }) {
  assertToolPermission(user, 'get_total_factory_payments');
  const where: Prisma.PaymentWhereInput = {};
  if (input.season) {
    where.cropSeason = { code: input.season };
  }

  const agg = await prisma.payment.aggregate({
    where,
    _sum: {
      totalPayable: true,
      previousOutstanding: true,
      advancePayment: true,
      amountPaid: true,
      remainingBalance: true,
    },
    _count: { id: true },
  });

  const pendingCount = await prisma.payment.count({
    where: { ...where, remainingBalance: { gt: 0 } },
  });

  return {
    currency: 'INR',
    season: input.season ?? 'ALL',
    totalPaymentRecords: agg._count.id,
    pendingPaymentRecords: pendingCount,
    totalPayable: money(agg._sum.totalPayable),
    totalPreviousOutstanding: money(agg._sum.previousOutstanding),
    totalAdvancePaid: money(agg._sum.advancePayment),
    totalAmountPaid: money(agg._sum.amountPaid),
    totalPendingBalance: money(agg._sum.remainingBalance),
  };
}

export async function getTopSugarcaneSuppliers(
  user: McpUserContext,
  input: { limit: number; season?: string }
) {
  assertToolPermission(user, 'get_top_sugarcane_suppliers');
  const where: Prisma.SugarcaneDeliveryWhereInput = { deletedAt: null };
  if (input.season) where.seasonLabel = input.season;

  const grouped = await prisma.sugarcaneDelivery.groupBy({
    by: ['farmerId'],
    where,
    _sum: { netWeightTonnes: true },
    _count: { id: true },
    orderBy: { _sum: { netWeightTonnes: 'desc' } },
    take: input.limit,
  });

  const farmerIds = grouped.map((g) => g.farmerId);
  const farmers = await prisma.farmer.findMany({
    where: { id: { in: farmerIds } },
    select: { id: true, farmerCode: true, fullName: true, villageName: true, sugarcaneVariety: true },
  });
  const map = new Map(farmers.map((f) => [f.id, f]));

  return {
    season: input.season ?? 'ALL',
    suppliers: grouped.map((g, idx) => {
      const f = map.get(g.farmerId);
      return {
        rank: idx + 1,
        farmerCode: f?.farmerCode ?? 'UNKNOWN',
        farmerName: f?.fullName ?? 'Unknown Farmer',
        village: f?.villageName ?? 'Unknown',
        variety: f?.sugarcaneVariety ?? '-',
        deliveryCount: g._count.id,
        totalTonnes: new Prisma.Decimal(g._sum.netWeightTonnes ?? 0).toFixed(3),
      };
    }),
  };
}

export async function generateFarmerReport(
  user: McpUserContext,
  input: { farmerIdentifier?: string; reportType: 'FARMER_SUMMARY' | 'MONTHLY_SUPPLY' | 'PAYMENT_SUMMARY' | 'VILLAGE_SUMMARY'; season?: string }
) {
  assertToolPermission(user, 'generate_farmer_report');
  await writeAudit(user, 'MCP_GENERATE_REPORT', 'report', null, {
    reportType: input.reportType,
    season: input.season ?? 'ALL',
  });

  if (input.reportType === 'MONTHLY_SUPPLY') {
    const where: Prisma.SugarcaneDeliveryWhereInput = { deletedAt: null };
    if (input.season) where.seasonLabel = input.season;
    const deliveries = await prisma.sugarcaneDelivery.findMany({
      where,
      select: { deliveryDate: true, netWeightTonnes: true },
      orderBy: { deliveryDate: 'asc' },
    });

    const monthly = new Map<string, { deliveries: number; totalTonnes: Prisma.Decimal }>();
    for (const d of deliveries) {
      const month = d.deliveryDate.toISOString().slice(0, 7);
      const curr = monthly.get(month) ?? { deliveries: 0, totalTonnes: new Prisma.Decimal(0) };
      curr.deliveries += 1;
      curr.totalTonnes = curr.totalTonnes.plus(d.netWeightTonnes);
      monthly.set(month, curr);
    }

    return {
      reportType: 'MONTHLY_SUPPLY',
      generatedAt: new Date().toISOString(),
      season: input.season ?? 'ALL',
      rows: Array.from(monthly.entries()).map(([month, v]) => ({
        month,
        deliveries: v.deliveries,
        totalTonnes: v.totalTonnes.toFixed(3),
      })),
    };
  }

  if (input.reportType === 'VILLAGE_SUMMARY') {
    const farmers = await prisma.farmer.findMany({
      where: { deletedAt: null },
      select: { villageName: true, landAreaAcres: true, id: true },
    });
    const supply = await prisma.sugarcaneDelivery.groupBy({
      by: ['farmerId'],
      where: { deletedAt: null, ...(input.season ? { seasonLabel: input.season } : {}) },
      _sum: { netWeightTonnes: true },
    });
    const supplyByFarmer = new Map(supply.map((s) => [s.farmerId, s._sum.netWeightTonnes ?? new Prisma.Decimal(0)]));

    const byVillage = new Map<string, { farmerCount: number; totalAcres: Prisma.Decimal; totalTonnes: Prisma.Decimal }>();
    for (const f of farmers) {
      const curr = byVillage.get(f.villageName) ?? {
        farmerCount: 0,
        totalAcres: new Prisma.Decimal(0),
        totalTonnes: new Prisma.Decimal(0),
      };
      curr.farmerCount += 1;
      curr.totalAcres = curr.totalAcres.plus(f.landAreaAcres);
      curr.totalTonnes = curr.totalTonnes.plus(supplyByFarmer.get(f.id) ?? 0);
      byVillage.set(f.villageName, curr);
    }

    return {
      reportType: 'VILLAGE_SUMMARY',
      generatedAt: new Date().toISOString(),
      rows: Array.from(byVillage.entries())
        .map(([village, v]) => ({
          village,
          farmerCount: v.farmerCount,
          totalAcres: v.totalAcres.toFixed(2),
          totalTonnes: v.totalTonnes.toFixed(3),
        }))
        .sort((a, b) => a.village.localeCompare(b.village)),
    };
  }

  if (input.reportType === 'PAYMENT_SUMMARY') {
    const summary = await getTotalFactoryPayments(user, { season: input.season });
    const pending = await getPendingPayments(user, {});
    return {
      reportType: 'PAYMENT_SUMMARY',
      generatedAt: new Date().toISOString(),
      summary,
      topPending: pending.pendingPayments.slice(0, 10),
    };
  }

  // FARMER_SUMMARY
  if (input.farmerIdentifier) {
    const [profile, supply, payments] = await Promise.all([
      getFarmerById(user, { farmerId: input.farmerIdentifier }),
      getFarmerSupplyHistory(user, { farmerIdentifier: input.farmerIdentifier, season: input.season }),
      getFarmerPaymentHistory(user, { farmerIdentifier: input.farmerIdentifier }),
    ]);
    return { reportType: 'FARMER_SUMMARY', generatedAt: new Date().toISOString(), profile, supply, payments };
  }

  const all = await getAllFarmers(user, { page: 1, limit: 100, sortOrder: 'asc' });
  return { reportType: 'FARMER_SUMMARY', generatedAt: new Date().toISOString(), ...all };
}

export async function getDashboardStatistics(user: McpUserContext, input: { season?: string }) {
  assertToolPermission(user, 'get_dashboard_statistics');
  const activeSeason = input.season
    ? await prisma.cropSeason.findFirst({ where: { code: input.season } })
    : await prisma.cropSeason.findFirst({ where: { status: 'ACTIVE' }, orderBy: { startDate: 'desc' } });

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const [
    totalFarmers,
    activeFarmers,
    newRegistrations,
    totalSupplyAgg,
    seasonSupplyAgg,
    paymentsAgg,
    settings,
  ] = await Promise.all([
    prisma.farmer.count({ where: { deletedAt: null } }),
    prisma.farmer.count({ where: { deletedAt: null, status: 'ACTIVE' } }),
    prisma.farmer.count({ where: { deletedAt: null, registrationDate: { gte: monthStart } } }),
    prisma.sugarcaneDelivery.aggregate({ where: { deletedAt: null }, _sum: { netWeightTonnes: true }, _count: { id: true } }),
    prisma.sugarcaneDelivery.aggregate({
      where: { deletedAt: null, ...(activeSeason ? { seasonLabel: activeSeason.code } : {}) },
      _sum: { netWeightTonnes: true },
    }),
    prisma.payment.aggregate({
      _sum: { totalPayable: true, advancePayment: true, amountPaid: true, remainingBalance: true },
    }),
    prisma.factorySettings.findFirst(),
  ]);

  return {
    factory: settings?.factoryName ?? 'Kopargaon Sahakari Smart Sugar Factory',
    location: settings ? `${settings.defaultTaluka}, ${settings.defaultDistrict}, ${settings.defaultState}` : 'Kopargaon, Ahilyanagar, Maharashtra',
    activeSeason: activeSeason?.code ?? 'ALL',
    currency: settings?.currency ?? 'INR',
    totalRegisteredFarmers: totalFarmers,
    activeFarmers,
    newFarmerRegistrationsThisMonth: newRegistrations,
    totalSugarcaneSuppliedTonnes: dec(totalSupplyAgg._sum.netWeightTonnes).toFixed(3),
    seasonSugarcaneReceivedTonnes: dec(seasonSupplyAgg._sum.netWeightTonnes).toFixed(3),
    totalDeliveries: totalSupplyAgg._count.id,
    totalPayableAmount: money(paymentsAgg._sum.totalPayable),
    totalAdvancePaid: money(paymentsAgg._sum.advancePayment),
    totalAmountPaid: money(paymentsAgg._sum.amountPaid),
    totalPendingPayments: money(paymentsAgg._sum.remainingBalance),
  };
}

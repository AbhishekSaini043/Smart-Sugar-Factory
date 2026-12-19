import { Prisma } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate, requirePermission('dashboard:read'));

// GET /api/dashboard/stats
router.get('/stats', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const requestedSeason = typeof req.query.season === 'string' ? req.query.season : undefined;
    const activeSeason = requestedSeason
      ? await prisma.cropSeason.findFirst({ where: { code: requestedSeason } })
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
      prisma.sugarcaneDelivery.aggregate({
        where: { deletedAt: null },
        _sum: { netWeightTonnes: true },
        _count: { id: true },
      }),
      prisma.sugarcaneDelivery.aggregate({
        where: { deletedAt: null, ...(activeSeason ? { seasonLabel: activeSeason.code } : {}) },
        _sum: { netWeightTonnes: true },
      }),
      prisma.payment.aggregate({
        _sum: {
          totalPayable: true,
          previousOutstanding: true,
          advancePayment: true,
          amountPaid: true,
          remainingBalance: true,
        },
      }),
      prisma.factorySettings.findFirst(),
    ]);

    const totalPayable = new Prisma.Decimal(paymentsAgg._sum.totalPayable ?? 0);
    const totalAdvance = new Prisma.Decimal(paymentsAgg._sum.advancePayment ?? 0);
    const totalPaid = new Prisma.Decimal(paymentsAgg._sum.amountPaid ?? 0);
    const totalPending = new Prisma.Decimal(paymentsAgg._sum.remainingBalance ?? 0);

    res.json({
      activeSeason: activeSeason?.code ?? 'ALL',
      currency: settings?.currency ?? 'INR',
      location: settings
        ? `${settings.defaultTaluka}, ${settings.defaultDistrict}, ${settings.defaultState}`
        : 'Kopargaon, Ahilyanagar, Maharashtra',
      stats: {
        totalRegisteredFarmers: totalFarmers,
        activeFarmers,
        newFarmerRegistrations: newRegistrations,
        totalSugarcaneSupplied: Number(new Prisma.Decimal(totalSupplyAgg._sum.netWeightTonnes ?? 0).toFixed(3)),
        totalSugarcaneThisSeason: Number(new Prisma.Decimal(seasonSupplyAgg._sum.netWeightTonnes ?? 0).toFixed(3)),
        totalDeliveries: totalSupplyAgg._count.id,
        totalAmountPayable: Number(totalPayable.toFixed(2)),
        totalAdvancePaid: Number(totalAdvance.toFixed(2)),
        totalAmountPaid: Number(totalPaid.toFixed(2)),
        totalPendingPayments: Number(totalPending.toFixed(2)),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/dashboard/charts
router.get('/charts', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [deliveries, payments, farmers] = await Promise.all([
      prisma.sugarcaneDelivery.findMany({
        where: { deletedAt: null },
        include: { farmer: { select: { fullName: true, farmerCode: true } } },
        orderBy: { deliveryDate: 'asc' },
      }),
      prisma.payment.findMany({
        orderBy: { paymentDate: 'asc' },
      }),
      prisma.farmer.findMany({
        where: { deletedAt: null },
        select: { villageName: true },
      }),
    ]);

    // 1. Monthly sugarcane supply
    const monthlySupplyMap = new Map<string, Prisma.Decimal>();
    for (const d of deliveries) {
      const m = d.deliveryDate.toISOString().slice(0, 7);
      monthlySupplyMap.set(m, (monthlySupplyMap.get(m) ?? new Prisma.Decimal(0)).plus(d.netWeightTonnes));
    }
    const monthlySupply = Array.from(monthlySupplyMap.entries()).map(([month, tonnes]) => ({
      month,
      tonnes: Number(tonnes.toFixed(3)),
    }));

    // 2. Farmer-wise sugarcane supply
    const farmerSupplyMap = new Map<string, { name: string; tonnes: Prisma.Decimal }>();
    for (const d of deliveries) {
      const key = d.farmer.farmerCode;
      const curr = farmerSupplyMap.get(key) ?? { name: d.farmer.fullName, tonnes: new Prisma.Decimal(0) };
      curr.tonnes = curr.tonnes.plus(d.netWeightTonnes);
      farmerSupplyMap.set(key, curr);
    }
    const farmerWiseSupply = Array.from(farmerSupplyMap.values())
      .map((v) => ({ farmer: v.name, tonnes: Number(v.tonnes.toFixed(3)) }))
      .sort((a, b) => b.tonnes - a.tonnes)
      .slice(0, 10);

    // 3. Monthly payments
    const monthlyPaymentMap = new Map<string, { paid: Prisma.Decimal; pending: Prisma.Decimal }>();
    for (const p of payments) {
      const m = p.paymentDate.toISOString().slice(0, 7);
      const curr = monthlyPaymentMap.get(m) ?? { paid: new Prisma.Decimal(0), pending: new Prisma.Decimal(0) };
      curr.paid = curr.paid.plus(p.amountPaid).plus(p.advancePayment);
      curr.pending = curr.pending.plus(p.remainingBalance);
      monthlyPaymentMap.set(m, curr);
    }
    const monthlyPayments = Array.from(monthlyPaymentMap.entries()).map(([month, v]) => ({
      month,
      paid: Number(v.paid.toFixed(2)),
      pending: Number(v.pending.toFixed(2)),
    }));

    // 4. Paid vs pending payments
    let paidSum = new Prisma.Decimal(0);
    let pendingSum = new Prisma.Decimal(0);
    for (const p of payments) {
      paidSum = paidSum.plus(p.amountPaid).plus(p.advancePayment);
      if (p.remainingBalance.gt(0)) {
        pendingSum = pendingSum.plus(p.remainingBalance);
      }
    }
    const paidVsPending = [
      { name: 'Paid & Advance', value: Number(paidSum.toFixed(2)) },
      { name: 'Pending Balance', value: Number(pendingSum.toFixed(2)) },
    ];

    // 5. Village-wise farmer distribution
    const villageMap = new Map<string, number>();
    for (const f of farmers) {
      villageMap.set(f.villageName, (villageMap.get(f.villageName) ?? 0) + 1);
    }
    const villageDistribution = Array.from(villageMap.entries())
      .map(([village, count]) => ({ village, count }))
      .sort((a, b) => a.village.localeCompare(b.village));

    res.json({
      monthlySupply,
      farmerWiseSupply,
      monthlyPayments,
      paidVsPending,
      villageDistribution,
    });
  } catch (err) {
    next(err);
  }
});

export default router;

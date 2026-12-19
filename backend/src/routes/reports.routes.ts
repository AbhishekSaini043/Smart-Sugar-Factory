import { Prisma } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { toCsv } from '../utils/csv.js';

const router = Router();
router.use(authenticate, requirePermission('reports:read'));

// GET /api/reports/farmer-supply
router.get('/farmer-supply', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const season = typeof req.query.season === 'string' && req.query.season ? req.query.season : undefined;
    const farmers = await prisma.farmer.findMany({
      where: { deletedAt: null },
      orderBy: { fullName: 'asc' },
      include: {
        deliveries: { where: { deletedAt: null, ...(season ? { seasonLabel: season } : {}) } },
        payments: true,
      },
    });

    const rows = farmers.map((f) => {
      const totalTonnes = f.deliveries.reduce((sum, d) => sum.plus(d.netWeightTonnes), new Prisma.Decimal(0));
      const totalPayable = f.payments.reduce((sum, p) => sum.plus(p.totalPayable), new Prisma.Decimal(0));
      const totalPaid = f.payments.reduce(
        (sum, p) => sum.plus(p.amountPaid).plus(p.advancePayment),
        new Prisma.Decimal(0)
      );
      const pending = f.payments.reduce((sum, p) => sum.plus(p.remainingBalance), new Prisma.Decimal(0));
      return {
        farmerId: f.id,
        farmerCode: f.farmerCode,
        fullName: f.fullName,
        villageName: f.villageName,
        landAreaAcres: Number(f.landAreaAcres.toFixed(2)),
        variety: f.sugarcaneVariety,
        deliveryCount: f.deliveries.length,
        totalTonnes: Number(totalTonnes.toFixed(3)),
        totalPayable: Number(totalPayable.toFixed(2)),
        totalPaid: Number(totalPaid.toFixed(2)),
        pendingBalance: Number(pending.toFixed(2)),
      };
    });

    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/monthly-supply
router.get('/monthly-supply', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const season = typeof req.query.season === 'string' && req.query.season ? req.query.season : undefined;
    const deliveries = await prisma.sugarcaneDelivery.findMany({
      where: { deletedAt: null, ...(season ? { seasonLabel: season } : {}) },
      orderBy: { deliveryDate: 'asc' },
    });

    const map = new Map<string, { deliveries: number; totalTonnes: Prisma.Decimal }>();
    for (const d of deliveries) {
      const m = d.deliveryDate.toISOString().slice(0, 7);
      const curr = map.get(m) ?? { deliveries: 0, totalTonnes: new Prisma.Decimal(0) };
      curr.deliveries += 1;
      curr.totalTonnes = curr.totalTonnes.plus(d.netWeightTonnes);
      map.set(m, curr);
    }

    res.json({
      data: Array.from(map.entries()).map(([month, v]) => ({
        month,
        deliveries: v.deliveries,
        totalTonnes: Number(v.totalTonnes.toFixed(3)),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/export?type=farmers|supply|payments
router.get('/export', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const type = String(req.query.type ?? 'farmers');

    if (type === 'supply') {
      const rows = await prisma.sugarcaneDelivery.findMany({
        where: { deletedAt: null },
        include: { farmer: { select: { farmerCode: true, fullName: true, villageName: true } } },
        orderBy: { deliveryDate: 'desc' },
      });
      const csv = toCsv(
        ['Supply Code', 'Date', 'Farmer Code', 'Farmer Name', 'Village', 'Vehicle', 'Variety', 'Net Weight (MT)', 'Grade', 'Season', 'Receipt'],
        rows.map((r) => [
          r.supplyCode,
          r.deliveryDate.toISOString().slice(0, 10),
          r.farmer.farmerCode,
          r.farmer.fullName,
          r.farmer.villageName,
          r.vehicleNumber,
          r.sugarcaneVariety,
          r.netWeightTonnes.toFixed(3),
          r.qualityGrade,
          r.seasonLabel,
          r.receiptNumber,
        ])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="sugarcane-supply-report.csv"');
      res.send(csv);
      return;
    }

    if (type === 'payments') {
      const rows = await prisma.payment.findMany({
        include: { farmer: { select: { farmerCode: true, fullName: true, villageName: true } } },
        orderBy: { paymentDate: 'desc' },
      });
      const csv = toCsv(
        ['Payment Code', 'Date', 'Farmer Code', 'Farmer Name', 'Village', 'Quantity (MT)', 'Rate (INR)', 'Total Payable', 'Prev Outstanding', 'Advance', 'Amount Paid', 'Remaining Balance', 'Status'],
        rows.map((r) => [
          r.paymentCode,
          r.paymentDate.toISOString().slice(0, 10),
          r.farmer.farmerCode,
          r.farmer.fullName,
          r.farmer.villageName,
          r.sugarcaneQuantity.toFixed(3),
          r.ratePerTonne.toFixed(2),
          r.totalPayable.toFixed(2),
          r.previousOutstanding.toFixed(2),
          r.advancePayment.toFixed(2),
          r.amountPaid.toFixed(2),
          r.remainingBalance.toFixed(2),
          r.paymentStatus,
        ])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="farmer-payments-report.csv"');
      res.send(csv);
      return;
    }

    // Default: farmers
    const rows = await prisma.farmer.findMany({ where: { deletedAt: null }, orderBy: { fullName: 'asc' } });
    const csv = toCsv(
      ['Farmer Code', 'Full Name', 'Father Name', 'Mobile', 'Village', 'Taluka', 'District', 'State', 'PIN', 'Land (Acres)', 'Variety', 'Season', 'Status', 'Registered'],
      rows.map((r) => [
        r.farmerCode,
        r.fullName,
        r.fatherName,
        r.mobileNumber,
        r.villageName,
        r.taluka,
        r.district,
        r.state,
        r.pinCode,
        r.landAreaAcres.toFixed(2),
        r.sugarcaneVariety,
        r.cropSeasonLabel,
        r.status,
        r.registrationDate.toISOString().slice(0, 10),
      ])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="registered-farmers-report.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/audit-logs
router.get('/audit-logs', requirePermission('audit:read'), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ data: logs });
  } catch (err) {
    next(err);
  }
});

export default router;

import { Prisma } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { logAudit } from '../utils/audit.js';
import { NotFoundError } from '../utils/errors.js';
import { createSupplyBodySchema, updateSupplyBodySchema, uuidParamSchema } from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

function serializeDelivery(d: {
  id: string;
  supplyCode: string;
  farmerId: string;
  cropSeasonId: string | null;
  seasonLabel: string;
  deliveryDate: Date;
  vehicleNumber: string;
  sugarcaneVariety: string;
  netWeightTonnes: Prisma.Decimal;
  qualityGrade: string;
  brixPercent: Prisma.Decimal | null;
  receiptNumber: string;
  notes: string | null;
  createdAt: Date;
  farmer?: { farmerCode: string; fullName: string; villageName: string };
}) {
  return {
    id: d.id,
    supplyCode: d.supplyCode,
    farmerId: d.farmerId,
    farmerCode: d.farmer?.farmerCode,
    farmerName: d.farmer?.fullName,
    villageName: d.farmer?.villageName,
    cropSeasonId: d.cropSeasonId,
    seasonLabel: d.seasonLabel,
    deliveryDate: d.deliveryDate.toISOString().slice(0, 10),
    vehicleNumber: d.vehicleNumber,
    sugarcaneVariety: d.sugarcaneVariety,
    netWeightTonnes: Number(new Prisma.Decimal(d.netWeightTonnes).toFixed(3)),
    qualityGrade: d.qualityGrade,
    brixPercent: d.brixPercent ? Number(new Prisma.Decimal(d.brixPercent).toFixed(2)) : null,
    receiptNumber: d.receiptNumber,
    notes: d.notes,
    createdAt: d.createdAt.toISOString(),
  };
}

// GET /api/supply
router.get('/', requirePermission('supply:read'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const season = typeof req.query.season === 'string' ? req.query.season.trim() : '';
    const village = typeof req.query.village === 'string' ? req.query.village.trim() : '';
    const fromDate = typeof req.query.fromDate === 'string' ? req.query.fromDate : '';
    const toDate = typeof req.query.toDate === 'string' ? req.query.toDate : '';

    const where: Prisma.SugarcaneDeliveryWhereInput = { deletedAt: null };
    if (season) where.seasonLabel = season;
    if (fromDate || toDate) {
      where.deliveryDate = {
        ...(fromDate ? { gte: new Date(fromDate) } : {}),
        ...(toDate ? { lte: new Date(toDate) } : {}),
      };
    }
    if (search || village) {
      where.AND = [
        ...(village
          ? [{ farmer: { villageName: { equals: village, mode: 'insensitive' as const } } }]
          : []),
        ...(search
          ? [
              {
                OR: [
                  { supplyCode: { contains: search, mode: 'insensitive' as const } },
                  { receiptNumber: { contains: search, mode: 'insensitive' as const } },
                  { vehicleNumber: { contains: search, mode: 'insensitive' as const } },
                  { farmer: { fullName: { contains: search, mode: 'insensitive' as const } } },
                  { farmer: { farmerCode: { contains: search, mode: 'insensitive' as const } } },
                ],
              },
            ]
          : []),
      ];
    }

    const [total, items, agg] = await Promise.all([
      prisma.sugarcaneDelivery.count({ where }),
      prisma.sugarcaneDelivery.findMany({
        where,
        include: { farmer: { select: { farmerCode: true, fullName: true, villageName: true } } },
        orderBy: { deliveryDate: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.sugarcaneDelivery.aggregate({
        where,
        _sum: { netWeightTonnes: true },
      }),
    ]);

    res.json({
      data: items.map(serializeDelivery),
      totals: {
        totalWeightTonnes: Number(new Prisma.Decimal(agg._sum.netWeightTonnes ?? 0).toFixed(3)),
        deliveryCount: total,
      },
      pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/supply
router.post(
  '/',
  requirePermission('supply:write'),
  validate({ body: createSupplyBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body;
      const farmer = await prisma.farmer.findFirst({ where: { id: body.farmerId, deletedAt: null } });
      if (!farmer) throw new NotFoundError('Farmer not found');

      const activeSeason = body.cropSeasonId
        ? await prisma.cropSeason.findUnique({ where: { id: body.cropSeasonId } })
        : await prisma.cropSeason.findFirst({ where: { status: 'ACTIVE' }, orderBy: { startDate: 'desc' } });

      const count = await prisma.sugarcaneDelivery.count();
      const suffix = String(count + 1).padStart(4, '0');
      const uniquePart = Date.now().toString().slice(-4);
      const supplyCode = `SUP-${suffix}-${uniquePart}`;
      const receiptNumber = body.receiptNumber ?? `RCP-${new Date().getFullYear()}-${suffix}-${uniquePart}`;

      const created = await prisma.sugarcaneDelivery.create({
        data: {
          supplyCode,
          farmerId: farmer.id,
          cropSeasonId: activeSeason?.id ?? null,
          seasonLabel: body.seasonLabel ?? activeSeason?.code ?? '2026-27',
          deliveryDate: new Date(body.deliveryDate),
          vehicleNumber: body.vehicleNumber.toUpperCase(),
          sugarcaneVariety: body.sugarcaneVariety,
          netWeightTonnes: new Prisma.Decimal(body.netWeightTonnes).toDecimalPlaces(3),
          qualityGrade: body.qualityGrade,
          brixPercent: body.brixPercent != null ? new Prisma.Decimal(body.brixPercent).toDecimalPlaces(2) : null,
          receiptNumber,
          notes: body.notes ?? null,
          recordedById: req.user!.id,
        },
        include: { farmer: { select: { farmerCode: true, fullName: true, villageName: true } } },
      });

      await logAudit({
        userId: req.user!.id,
        userEmail: req.user!.email,
        userRole: req.user!.role,
        action: 'SUPPLY_RECORDED',
        entityType: 'sugarcane_delivery',
        entityId: created.id,
        details: { supplyCode: created.supplyCode, farmerCode: farmer.farmerCode, netWeightTonnes: body.netWeightTonnes },
        ipAddress: req.ip,
      });

      res.status(201).json({ data: serializeDelivery(created) });
    } catch (err) {
      next(err);
    }
  }
);

// PUT /api/supply/:id
router.put(
  '/:id',
  requirePermission('supply:write'),
  validate({ params: uuidParamSchema, body: updateSupplyBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await prisma.sugarcaneDelivery.findFirst({ where: { id: String(req.params.id), deletedAt: null } });
      if (!existing) throw new NotFoundError('Delivery record not found');

      const body = req.body;
      const updated = await prisma.sugarcaneDelivery.update({
        where: { id: existing.id },
        data: {
          ...(body.deliveryDate ? { deliveryDate: new Date(body.deliveryDate) } : {}),
          ...(body.vehicleNumber ? { vehicleNumber: body.vehicleNumber.toUpperCase() } : {}),
          ...(body.sugarcaneVariety ? { sugarcaneVariety: body.sugarcaneVariety } : {}),
          ...(body.netWeightTonnes !== undefined
            ? { netWeightTonnes: new Prisma.Decimal(body.netWeightTonnes).toDecimalPlaces(3) }
            : {}),
          ...(body.qualityGrade ? { qualityGrade: body.qualityGrade } : {}),
          ...(body.brixPercent !== undefined
            ? { brixPercent: body.brixPercent === null ? null : new Prisma.Decimal(body.brixPercent).toDecimalPlaces(2) }
            : {}),
          ...(body.seasonLabel ? { seasonLabel: body.seasonLabel } : {}),
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
        },
        include: { farmer: { select: { farmerCode: true, fullName: true, villageName: true } } },
      });

      res.json({ data: serializeDelivery(updated) });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/supply/:id (soft delete)
router.delete(
  '/:id',
  requirePermission('supply:delete'),
  validate({ params: uuidParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await prisma.sugarcaneDelivery.findFirst({ where: { id: String(req.params.id), deletedAt: null } });
      if (!existing) throw new NotFoundError('Delivery record not found');
      await prisma.sugarcaneDelivery.update({ where: { id: existing.id }, data: { deletedAt: new Date() } });
      res.json({ message: 'Delivery record removed.' });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

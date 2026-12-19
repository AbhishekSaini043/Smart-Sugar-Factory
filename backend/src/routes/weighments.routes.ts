import { Prisma } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { logAudit } from '../utils/audit.js';
import { calculateWeighmentNetWeight } from '../utils/calculations.js';
import { AppError, NotFoundError } from '../utils/errors.js';
import { createWeighmentBodySchema, uuidParamSchema } from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

// GET /api/weighments
router.get('/', requirePermission('weighment:read'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where: Prisma.WeighmentRecordWhereInput = {};
    if (search) {
      where.OR = [
        { weighmentCode: { contains: search, mode: 'insensitive' } },
        { vehicleNumber: { contains: search, mode: 'insensitive' } },
        { weighbridgeRef: { contains: search, mode: 'insensitive' } },
        { farmer: { fullName: { contains: search, mode: 'insensitive' } } },
        { farmer: { farmerCode: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [total, records] = await Promise.all([
      prisma.weighmentRecord.count({ where }),
      prisma.weighmentRecord.findMany({
        where,
        include: {
          farmer: { select: { farmerCode: true, fullName: true, villageName: true } },
          delivery: { select: { supplyCode: true, receiptNumber: true } },
        },
        orderBy: { weighmentDate: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    res.json({
      data: records.map((r) => ({
        id: r.id,
        weighmentCode: r.weighmentCode,
        farmerId: r.farmerId,
        farmerCode: r.farmer.farmerCode,
        farmerName: r.farmer.fullName,
        villageName: r.farmer.villageName,
        deliveryId: r.deliveryId,
        supplyCode: r.delivery?.supplyCode ?? null,
        vehicleNumber: r.vehicleNumber,
        grossWeightTonnes: Number(new Prisma.Decimal(r.grossWeightTonnes).toFixed(3)),
        tareWeightTonnes: Number(new Prisma.Decimal(r.tareWeightTonnes).toFixed(3)),
        netWeightTonnes: Number(new Prisma.Decimal(r.netWeightTonnes).toFixed(3)),
        weighmentDate: r.weighmentDate.toISOString(),
        weighbridgeRef: r.weighbridgeRef,
        notes: r.notes,
      })),
      pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/weighments
router.post(
  '/',
  requirePermission('weighment:write'),
  validate({ body: createWeighmentBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body;
      const farmer = await prisma.farmer.findFirst({ where: { id: body.farmerId, deletedAt: null } });
      if (!farmer) throw new NotFoundError('Farmer not found');

      let weights;
      try {
        weights = calculateWeighmentNetWeight(body.grossWeightTonnes, body.tareWeightTonnes);
      } catch (err) {
        throw new AppError(400, 'INVALID_WEIGHT', (err as Error).message);
      }

      const count = await prisma.weighmentRecord.count();
      const weighmentCode = `WGM-${String(count + 1).padStart(4, '0')}-${Date.now().toString().slice(-4)}`;

      const created = await prisma.weighmentRecord.create({
        data: {
          weighmentCode,
          farmerId: farmer.id,
          deliveryId: body.deliveryId ?? null,
          vehicleNumber: body.vehicleNumber.toUpperCase(),
          grossWeightTonnes: weights.gross,
          tareWeightTonnes: weights.tare,
          netWeightTonnes: weights.net,
          weighmentDate: new Date(body.weighmentDate),
          weighbridgeRef: body.weighbridgeRef,
          notes: body.notes ?? null,
          recordedById: req.user!.id,
        },
        include: { farmer: { select: { farmerCode: true, fullName: true, villageName: true } } },
      });

      await logAudit({
        userId: req.user!.id,
        userEmail: req.user!.email,
        userRole: req.user!.role,
        action: 'WEIGHMENT_RECORDED',
        entityType: 'weighment_record',
        entityId: created.id,
        details: {
          weighmentCode: created.weighmentCode,
          gross: weights.gross.toFixed(3),
          tare: weights.tare.toFixed(3),
          net: weights.net.toFixed(3),
        },
        ipAddress: req.ip,
      });

      res.status(201).json({
        data: {
          ...created,
          grossWeightTonnes: Number(created.grossWeightTonnes.toFixed(3)),
          tareWeightTonnes: Number(created.tareWeightTonnes.toFixed(3)),
          netWeightTonnes: Number(created.netWeightTonnes.toFixed(3)),
          weighmentDate: created.weighmentDate.toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/weighments/:id
router.delete(
  '/:id',
  requirePermission('weighment:delete'),
  validate({ params: uuidParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await prisma.weighmentRecord.findUnique({ where: { id: String(req.params.id) } });
      if (!existing) throw new NotFoundError('Weighment record not found');
      await prisma.weighmentRecord.delete({ where: { id: existing.id } });
      res.json({ message: 'Weighment record deleted.' });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

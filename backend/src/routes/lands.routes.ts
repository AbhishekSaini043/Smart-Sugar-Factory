import { Prisma } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { NotFoundError } from '../utils/errors.js';
import {
  createLandBodySchema,
  createSeasonBodySchema,
  updateLandBodySchema,
  uuidParamSchema,
} from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

// GET /api/lands
router.get('/', requirePermission('lands:read'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const where: Prisma.FarmerLandWhereInput = { deletedAt: null };
    if (search) {
      where.OR = [
        { surveyNumber: { contains: search, mode: 'insensitive' } },
        { sugarcaneVariety: { contains: search, mode: 'insensitive' } },
        { soilType: { contains: search, mode: 'insensitive' } },
        { farmer: { fullName: { contains: search, mode: 'insensitive' } } },
        { farmer: { villageName: { contains: search, mode: 'insensitive' } } },
      ];
    }
    const lands = await prisma.farmerLand.findMany({
      where,
      include: {
        farmer: { select: { farmerCode: true, fullName: true, villageName: true } },
        cropSeason: { select: { code: true, name: true } },
      },
      orderBy: [{ farmer: { fullName: 'asc' } }, { surveyNumber: 'asc' }],
    });

    res.json({
      data: lands.map((l) => ({
        id: l.id,
        farmerId: l.farmerId,
        farmerCode: l.farmer.farmerCode,
        farmerName: l.farmer.fullName,
        villageName: l.farmer.villageName,
        cropSeasonId: l.cropSeasonId,
        seasonCode: l.cropSeason?.code ?? null,
        surveyNumber: l.surveyNumber,
        areaAcres: Number(new Prisma.Decimal(l.areaAcres).toFixed(2)),
        soilType: l.soilType,
        irrigationType: l.irrigationType,
        sugarcaneVariety: l.sugarcaneVariety,
        plantationDate: l.plantationDate?.toISOString().slice(0, 10) ?? null,
        expectedHarvestDate: l.expectedHarvestDate?.toISOString().slice(0, 10) ?? null,
        status: l.status,
        notes: l.notes,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/lands
router.post(
  '/',
  requirePermission('lands:write'),
  validate({ body: createLandBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body;
      const farmer = await prisma.farmer.findFirst({ where: { id: body.farmerId, deletedAt: null } });
      if (!farmer) throw new NotFoundError('Farmer not found');

      const created = await prisma.farmerLand.create({
        data: {
          farmerId: farmer.id,
          villageId: body.villageId ?? farmer.villageId ?? null,
          cropSeasonId: body.cropSeasonId ?? farmer.cropSeasonId ?? null,
          surveyNumber: body.surveyNumber,
          areaAcres: new Prisma.Decimal(body.areaAcres).toDecimalPlaces(2),
          soilType: body.soilType,
          irrigationType: body.irrigationType,
          sugarcaneVariety: body.sugarcaneVariety,
          plantationDate: body.plantationDate ? new Date(body.plantationDate) : null,
          expectedHarvestDate: body.expectedHarvestDate ? new Date(body.expectedHarvestDate) : null,
          status: body.status,
          notes: body.notes ?? null,
        },
      });
      res.status(201).json({ data: { ...created, areaAcres: Number(created.areaAcres.toFixed(2)) } });
    } catch (err) {
      next(err);
    }
  }
);

// PUT /api/lands/:id
router.put(
  '/:id',
  requirePermission('lands:write'),
  validate({ params: uuidParamSchema, body: updateLandBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await prisma.farmerLand.findFirst({ where: { id: String(req.params.id), deletedAt: null } });
      if (!existing) throw new NotFoundError('Land plot not found');
      const b = req.body;
      const updated = await prisma.farmerLand.update({
        where: { id: existing.id },
        data: {
          ...(b.surveyNumber ? { surveyNumber: b.surveyNumber } : {}),
          ...(b.areaAcres !== undefined ? { areaAcres: new Prisma.Decimal(b.areaAcres).toDecimalPlaces(2) } : {}),
          ...(b.soilType ? { soilType: b.soilType } : {}),
          ...(b.irrigationType ? { irrigationType: b.irrigationType } : {}),
          ...(b.sugarcaneVariety ? { sugarcaneVariety: b.sugarcaneVariety } : {}),
          ...(b.plantationDate !== undefined
            ? { plantationDate: b.plantationDate ? new Date(b.plantationDate) : null }
            : {}),
          ...(b.expectedHarvestDate !== undefined
            ? { expectedHarvestDate: b.expectedHarvestDate ? new Date(b.expectedHarvestDate) : null }
            : {}),
          ...(b.status ? { status: b.status } : {}),
          ...(b.notes !== undefined ? { notes: b.notes } : {}),
        },
      });
      res.json({ data: { ...updated, areaAcres: Number(updated.areaAcres.toFixed(2)) } });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/lands/:id (soft delete)
router.delete(
  '/:id',
  requirePermission('lands:write'),
  validate({ params: uuidParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await prisma.farmerLand.update({ where: { id: String(req.params.id) }, data: { deletedAt: new Date() } });
      res.json({ message: 'Land plot archived.' });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/lands/seasons
router.get('/seasons', requirePermission('lands:read'), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const seasons = await prisma.cropSeason.findMany({ orderBy: { startDate: 'desc' } });
    res.json({
      data: seasons.map((s) => ({
        ...s,
        startDate: s.startDate.toISOString().slice(0, 10),
        endDate: s.endDate.toISOString().slice(0, 10),
        baseRatePerTonne: Number(new Prisma.Decimal(s.baseRatePerTonne).toFixed(2)),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/lands/seasons
router.post(
  '/seasons',
  requirePermission('settings:write'),
  validate({ body: createSeasonBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const b = req.body;
      const created = await prisma.cropSeason.create({
        data: {
          code: b.code,
          name: b.name,
          startDate: new Date(b.startDate),
          endDate: new Date(b.endDate),
          baseRatePerTonne: new Prisma.Decimal(b.baseRatePerTonne).toDecimalPlaces(2),
          status: b.status,
        },
      });
      res.status(201).json({
        data: {
          ...created,
          startDate: created.startDate.toISOString().slice(0, 10),
          endDate: created.endDate.toISOString().slice(0, 10),
          baseRatePerTonne: Number(created.baseRatePerTonne.toFixed(2)),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

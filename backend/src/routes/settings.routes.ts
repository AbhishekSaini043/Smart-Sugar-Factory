import { Prisma } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { logAudit } from '../utils/audit.js';
import { createVillageBodySchema, updateSettingsBodySchema } from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

// GET /api/settings
router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const settings = await prisma.factorySettings.findFirst();
    if (!settings) {
      res.json({
        data: {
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
          defaultRatePerTonne: 3150,
          contactPhone: '+91-2423-000100',
          contactEmail: 'office@kopargaonsugar.example',
        },
      });
      return;
    }
    res.json({
      data: {
        ...settings,
        defaultRatePerTonne: Number(new Prisma.Decimal(settings.defaultRatePerTonne).toFixed(2)),
      },
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings
router.put(
  '/',
  requirePermission('settings:write'),
  validate({ body: updateSettingsBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await prisma.factorySettings.findFirst();
      const b = req.body;

      const updated = existing
        ? await prisma.factorySettings.update({
            where: { id: existing.id },
            data: {
              ...(b.factoryName ? { factoryName: b.factoryName } : {}),
              ...(b.defaultTaluka ? { defaultTaluka: b.defaultTaluka } : {}),
              ...(b.defaultDistrict ? { defaultDistrict: b.defaultDistrict } : {}),
              ...(b.defaultState ? { defaultState: b.defaultState } : {}),
              ...(b.defaultPinCode ? { defaultPinCode: b.defaultPinCode } : {}),
              ...(b.country ? { country: b.country } : {}),
              ...(b.currency ? { currency: b.currency } : {}),
              ...(b.timezone ? { timezone: b.timezone } : {}),
              ...(b.defaultRatePerTonne !== undefined
                ? { defaultRatePerTonne: new Prisma.Decimal(b.defaultRatePerTonne).toDecimalPlaces(2) }
                : {}),
              ...(b.contactPhone !== undefined ? { contactPhone: b.contactPhone } : {}),
              ...(b.contactEmail !== undefined ? { contactEmail: b.contactEmail || null } : {}),
              updatedById: req.user!.id,
            },
          })
        : await prisma.factorySettings.create({
            data: {
              factoryName: b.factoryName ?? 'Kopargaon Sahakari Smart Sugar Factory',
              factoryCode: 'KSSSF-001',
              defaultTaluka: b.defaultTaluka ?? 'Kopargaon',
              defaultDistrict: b.defaultDistrict ?? 'Ahilyanagar',
              defaultState: b.defaultState ?? 'Maharashtra',
              defaultPinCode: b.defaultPinCode ?? '423601',
              country: b.country ?? 'India',
              currency: b.currency ?? 'INR',
              timezone: b.timezone ?? 'Asia/Kolkata',
              defaultRatePerTonne: new Prisma.Decimal(b.defaultRatePerTonne ?? 3150).toDecimalPlaces(2),
              contactPhone: b.contactPhone ?? null,
              contactEmail: b.contactEmail || null,
              updatedById: req.user!.id,
            },
          });

      await logAudit({
        userId: req.user!.id,
        userEmail: req.user!.email,
        userRole: req.user!.role,
        action: 'FACTORY_SETTINGS_UPDATED',
        entityType: 'factory_settings',
        entityId: updated.id,
        details: {
          taluka: updated.defaultTaluka,
          district: updated.defaultDistrict,
          state: updated.defaultState,
          currency: updated.currency,
          timezone: updated.timezone,
        },
        ipAddress: req.ip,
      });

      res.json({
        data: {
          ...updated,
          defaultRatePerTonne: Number(updated.defaultRatePerTonne.toFixed(2)),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/settings/villages
router.get('/villages', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const villages = await prisma.village.findMany({ orderBy: { name: 'asc' } });
    res.json({ data: villages });
  } catch (err) {
    next(err);
  }
});

// POST /api/settings/villages
router.post(
  '/villages',
  requirePermission('settings:write'),
  validate({ body: createVillageBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const settings = await prisma.factorySettings.findFirst();
      const b = req.body;
      const created = await prisma.village.create({
        data: {
          name: b.name,
          taluka: b.taluka ?? settings?.defaultTaluka ?? 'Kopargaon',
          district: b.district ?? settings?.defaultDistrict ?? 'Ahilyanagar',
          state: b.state ?? settings?.defaultState ?? 'Maharashtra',
          pinCode: b.pinCode,
          isActive: b.isActive,
        },
      });
      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

import { Prisma } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { logAudit } from '../utils/audit.js';
import { encryptSensitive, extractLast4, maskWithLast4 } from '../utils/crypto.js';
import { NotFoundError } from '../utils/errors.js';
import {
  createFarmerBodySchema,
  farmerDocumentBodySchema,
  updateFarmerBodySchema,
  uuidParamSchema,
} from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

function serializeFarmer(f: {
  id: string;
  farmerCode: string;
  fullName: string;
  fatherName: string;
  mobileNumber: string;
  address: string;
  villageId: string | null;
  villageName: string;
  taluka: string;
  district: string;
  state: string;
  pinCode: string;
  aadhaarLast4: string | null;
  bankAccountLast4: string | null;
  bankName: string | null;
  bankIfsc: string | null;
  landAreaAcres: Prisma.Decimal;
  sugarcaneVariety: string;
  cropSeasonId: string | null;
  cropSeasonLabel: string;
  registrationDate: Date;
  status: string;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: f.id,
    farmerCode: f.farmerCode,
    fullName: f.fullName,
    fatherName: f.fatherName,
    mobileNumber: f.mobileNumber,
    address: f.address,
    villageId: f.villageId,
    villageName: f.villageName,
    taluka: f.taluka,
    district: f.district,
    state: f.state,
    pinCode: f.pinCode,
    aadhaarMasked: maskWithLast4(f.aadhaarLast4),
    bankAccountMasked: maskWithLast4(f.bankAccountLast4),
    bankName: f.bankName,
    bankIfsc: f.bankIfsc,
    landAreaAcres: Number(new Prisma.Decimal(f.landAreaAcres).toFixed(2)),
    sugarcaneVariety: f.sugarcaneVariety,
    cropSeasonId: f.cropSeasonId,
    cropSeasonLabel: f.cropSeasonLabel,
    registrationDate: f.registrationDate.toISOString().slice(0, 10),
    status: f.status,
    notes: f.notes,
    createdAt: f.createdAt.toISOString(),
    updatedAt: f.updatedAt.toISOString(),
  };
}

// GET /api/farmers (default alphabetical sort by fullName)
router.get('/', requirePermission('farmers:read'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const village = typeof req.query.village === 'string' ? req.query.village.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const variety = typeof req.query.variety === 'string' ? req.query.variety.trim() : '';
    const sortByRaw = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'fullName';
    const sortOrder = req.query.sortOrder === 'desc' ? 'desc' : 'asc';

    const allowedSorts: Record<string, keyof Prisma.FarmerOrderByWithRelationInput> = {
      fullName: 'fullName',
      farmerCode: 'farmerCode',
      villageName: 'villageName',
      landAreaAcres: 'landAreaAcres',
      registrationDate: 'registrationDate',
      status: 'status',
    };
    const sortField = allowedSorts[sortByRaw] ?? 'fullName';

    const where: Prisma.FarmerWhereInput = { deletedAt: null };
    if (search) {
      where.OR = [
        { fullName: { contains: search, mode: 'insensitive' } },
        { farmerCode: { contains: search, mode: 'insensitive' } },
        { mobileNumber: { contains: search, mode: 'insensitive' } },
        { villageName: { contains: search, mode: 'insensitive' } },
        { fatherName: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (village) where.villageName = { equals: village, mode: 'insensitive' };
    if (status && ['ACTIVE', 'INACTIVE', 'SUSPENDED'].includes(status)) {
      where.status = status as 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
    }
    if (variety) where.sugarcaneVariety = { contains: variety, mode: 'insensitive' };

    const [total, items] = await Promise.all([
      prisma.farmer.count({ where }),
      prisma.farmer.findMany({
        where,
        orderBy: { [sortField]: sortOrder },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    res.json({
      data: items.map(serializeFarmer),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/farmers/:id/profile
router.get(
  '/:id/profile',
  requirePermission('farmers:read'),
  validate({ params: uuidParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const farmer = await prisma.farmer.findFirst({
        where: { id: String(req.params.id), deletedAt: null },
        include: {
          lands: { where: { deletedAt: null }, orderBy: { surveyNumber: 'asc' } },
          documents: { orderBy: { createdAt: 'desc' } },
          deliveries: { where: { deletedAt: null }, orderBy: { deliveryDate: 'desc' } },
          weighments: { orderBy: { weighmentDate: 'desc' } },
          payments: {
            include: { transactions: { orderBy: { transactionDate: 'desc' } } },
            orderBy: { paymentDate: 'desc' },
          },
        },
      });

      if (!farmer) throw new NotFoundError('Farmer not found');

      const totalSupplied = farmer.deliveries.reduce(
        (acc, d) => acc.plus(d.netWeightTonnes),
        new Prisma.Decimal(0)
      );
      const totalPayable = farmer.payments.reduce((acc, p) => acc.plus(p.totalPayable), new Prisma.Decimal(0));
      const totalPaid = farmer.payments.reduce(
        (acc, p) => acc.plus(p.amountPaid).plus(p.advancePayment),
        new Prisma.Decimal(0)
      );
      const outstandingBalance = farmer.payments.reduce(
        (acc, p) => acc.plus(p.remainingBalance),
        new Prisma.Decimal(0)
      );

      res.json({
        farmer: serializeFarmer(farmer),
        summary: {
          totalDeliveries: farmer.deliveries.length,
          totalSugarcaneTonnes: Number(totalSupplied.toFixed(3)),
          totalPayable: Number(totalPayable.toFixed(2)),
          totalPaid: Number(totalPaid.toFixed(2)),
          outstandingBalance: Number(outstandingBalance.toFixed(2)),
        },
        lands: farmer.lands.map((l) => ({
          ...l,
          areaAcres: Number(new Prisma.Decimal(l.areaAcres).toFixed(2)),
          plantationDate: l.plantationDate?.toISOString().slice(0, 10) ?? null,
          expectedHarvestDate: l.expectedHarvestDate?.toISOString().slice(0, 10) ?? null,
        })),
        deliveries: farmer.deliveries.map((d) => ({
          ...d,
          deliveryDate: d.deliveryDate.toISOString().slice(0, 10),
          netWeightTonnes: Number(new Prisma.Decimal(d.netWeightTonnes).toFixed(3)),
          brixPercent: d.brixPercent ? Number(new Prisma.Decimal(d.brixPercent).toFixed(2)) : null,
        })),
        weighments: farmer.weighments.map((w) => ({
          ...w,
          grossWeightTonnes: Number(new Prisma.Decimal(w.grossWeightTonnes).toFixed(3)),
          tareWeightTonnes: Number(new Prisma.Decimal(w.tareWeightTonnes).toFixed(3)),
          netWeightTonnes: Number(new Prisma.Decimal(w.netWeightTonnes).toFixed(3)),
          weighmentDate: w.weighmentDate.toISOString(),
        })),
        payments: farmer.payments.map((p) => ({
          ...p,
          sugarcaneQuantity: Number(new Prisma.Decimal(p.sugarcaneQuantity).toFixed(3)),
          ratePerTonne: Number(new Prisma.Decimal(p.ratePerTonne).toFixed(2)),
          totalPayable: Number(new Prisma.Decimal(p.totalPayable).toFixed(2)),
          previousOutstanding: Number(new Prisma.Decimal(p.previousOutstanding).toFixed(2)),
          advancePayment: Number(new Prisma.Decimal(p.advancePayment).toFixed(2)),
          amountPaid: Number(new Prisma.Decimal(p.amountPaid).toFixed(2)),
          remainingBalance: Number(new Prisma.Decimal(p.remainingBalance).toFixed(2)),
          paymentDate: p.paymentDate.toISOString().slice(0, 10),
          transactions: p.transactions.map((t) => ({
            ...t,
            amount: Number(new Prisma.Decimal(t.amount).toFixed(2)),
            transactionDate: t.transactionDate.toISOString(),
          })),
        })),
        documents: farmer.documents,
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/farmers
router.post(
  '/',
  requirePermission('farmers:write'),
  validate({ body: createFarmerBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body;
      const [settings, activeSeason, totalCount] = await Promise.all([
        prisma.factorySettings.findFirst(),
        prisma.cropSeason.findFirst({ where: { status: 'ACTIVE' }, orderBy: { startDate: 'desc' } }),
        prisma.farmer.count(),
      ]);

      const taluka = body.taluka ?? settings?.defaultTaluka ?? 'Kopargaon';
      const district = body.district ?? settings?.defaultDistrict ?? 'Ahilyanagar';
      const state = body.state ?? settings?.defaultState ?? 'Maharashtra';
      const prefix = taluka.slice(0, 3).toUpperCase();
      let farmerCode = `${prefix}-F-${String(totalCount + 1).padStart(3, '0')}`;
      const exists = await prisma.farmer.findUnique({ where: { farmerCode } });
      if (exists) farmerCode = `${prefix}-F-${Date.now().toString().slice(-5)}`;

      const village = await prisma.village.findFirst({
        where: { name: { equals: body.villageName, mode: 'insensitive' } },
      });

      const created = await prisma.farmer.create({
        data: {
          farmerCode,
          fullName: body.fullName,
          fatherName: body.fatherName,
          mobileNumber: body.mobileNumber,
          address: body.address,
          villageId: village?.id ?? null,
          villageName: body.villageName,
          taluka,
          district,
          state,
          pinCode: body.pinCode,
          aadhaarEncrypted: body.aadhaarNumber ? encryptSensitive(body.aadhaarNumber) : null,
          aadhaarLast4: body.aadhaarNumber ? extractLast4(body.aadhaarNumber) : null,
          bankAccountEncrypted: body.bankAccountNumber ? encryptSensitive(body.bankAccountNumber) : null,
          bankAccountLast4: body.bankAccountNumber ? extractLast4(body.bankAccountNumber) : null,
          bankName: body.bankName || null,
          bankIfsc: body.bankIfsc || null,
          landAreaAcres: new Prisma.Decimal(body.landAreaAcres).toDecimalPlaces(2),
          sugarcaneVariety: body.sugarcaneVariety,
          cropSeasonId: body.cropSeasonId ?? activeSeason?.id ?? null,
          cropSeasonLabel: body.cropSeasonLabel ?? activeSeason?.code ?? '2026-27',
          registrationDate: body.registrationDate ? new Date(body.registrationDate) : new Date(),
          status: body.status,
          notes: body.notes || null,
        },
      });

      await logAudit({
        userId: req.user!.id,
        userEmail: req.user!.email,
        userRole: req.user!.role,
        action: 'FARMER_CREATED',
        entityType: 'farmer',
        entityId: created.id,
        details: { farmerCode: created.farmerCode, fullName: created.fullName },
        ipAddress: req.ip,
      });

      res.status(201).json({ data: serializeFarmer(created) });
    } catch (err) {
      next(err);
    }
  }
);

// PUT /api/farmers/:id
router.put(
  '/:id',
  requirePermission('farmers:write'),
  validate({ params: uuidParamSchema, body: updateFarmerBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await prisma.farmer.findFirst({ where: { id: String(req.params.id), deletedAt: null } });
      if (!existing) throw new NotFoundError('Farmer not found');

      const body = req.body;
      const data: Prisma.FarmerUpdateInput = {};
      if (body.fullName !== undefined) data.fullName = body.fullName;
      if (body.fatherName !== undefined) data.fatherName = body.fatherName;
      if (body.mobileNumber !== undefined) data.mobileNumber = body.mobileNumber;
      if (body.address !== undefined) data.address = body.address;
      if (body.villageName !== undefined) {
        data.villageName = body.villageName;
        const v = await prisma.village.findFirst({ where: { name: { equals: body.villageName, mode: 'insensitive' } } });
        data.village = v ? { connect: { id: v.id } } : { disconnect: true };
      }
      if (body.taluka !== undefined) data.taluka = body.taluka;
      if (body.district !== undefined) data.district = body.district;
      if (body.state !== undefined) data.state = body.state;
      if (body.pinCode !== undefined) data.pinCode = body.pinCode;
      if (body.aadhaarNumber) {
        data.aadhaarEncrypted = encryptSensitive(body.aadhaarNumber);
        data.aadhaarLast4 = extractLast4(body.aadhaarNumber);
      }
      if (body.bankAccountNumber) {
        data.bankAccountEncrypted = encryptSensitive(body.bankAccountNumber);
        data.bankAccountLast4 = extractLast4(body.bankAccountNumber);
      }
      if (body.bankName !== undefined) data.bankName = body.bankName || null;
      if (body.bankIfsc !== undefined) data.bankIfsc = body.bankIfsc || null;
      if (body.landAreaAcres !== undefined) data.landAreaAcres = new Prisma.Decimal(body.landAreaAcres).toDecimalPlaces(2);
      if (body.sugarcaneVariety !== undefined) data.sugarcaneVariety = body.sugarcaneVariety;
      if (body.cropSeasonLabel !== undefined) data.cropSeasonLabel = body.cropSeasonLabel;
      if (body.status !== undefined) data.status = body.status;
      if (body.notes !== undefined) data.notes = body.notes || null;

      const updated = await prisma.farmer.update({ where: { id: existing.id }, data });

      await logAudit({
        userId: req.user!.id,
        userEmail: req.user!.email,
        userRole: req.user!.role,
        action: 'FARMER_UPDATED',
        entityType: 'farmer',
        entityId: updated.id,
        details: { farmerCode: updated.farmerCode, updatedFields: Object.keys(data) },
        ipAddress: req.ip,
      });

      res.json({ data: serializeFarmer(updated) });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/farmers/:id (SOFT DELETE - preserves all financial history)
router.delete(
  '/:id',
  requirePermission('farmers:delete'),
  validate({ params: uuidParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await prisma.farmer.findFirst({ where: { id: String(req.params.id), deletedAt: null } });
      if (!existing) throw new NotFoundError('Farmer not found');

      await prisma.farmer.update({
        where: { id: existing.id },
        data: { deletedAt: new Date(), status: 'INACTIVE' },
      });

      await logAudit({
        userId: req.user!.id,
        userEmail: req.user!.email,
        userRole: req.user!.role,
        action: 'FARMER_SOFT_DELETED',
        entityType: 'farmer',
        entityId: existing.id,
        details: { farmerCode: existing.farmerCode, fullName: existing.fullName },
        ipAddress: req.ip,
      });

      res.json({ message: 'Farmer soft-deleted successfully. Financial history preserved.' });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/farmers/:id/documents
router.post(
  '/:id/documents',
  requirePermission('farmers:write'),
  validate({ params: uuidParamSchema, body: farmerDocumentBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const farmer = await prisma.farmer.findFirst({ where: { id: String(req.params.id), deletedAt: null } });
      if (!farmer) throw new NotFoundError('Farmer not found');

      const doc = await prisma.farmerDocument.create({
        data: {
          farmerId: farmer.id,
          docType: req.body.docType,
          docName: req.body.docName,
          storageKey: req.body.storageKey,
          notes: req.body.notes ?? null,
          uploadedById: req.user!.id,
        },
      });
      res.status(201).json({ data: doc });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

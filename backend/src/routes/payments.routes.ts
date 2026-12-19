import { Prisma } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { logAudit } from '../utils/audit.js';
import { calculatePaymentAmounts } from '../utils/calculations.js';
import { AppError, NotFoundError } from '../utils/errors.js';
import {
  addPaymentTransactionBodySchema,
  createPaymentBodySchema,
  uuidParamSchema,
} from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

function serializePayment(p: {
  id: string;
  paymentCode: string;
  farmerId: string;
  cropSeasonId: string | null;
  sugarcaneQuantity: Prisma.Decimal;
  ratePerTonne: Prisma.Decimal;
  totalPayable: Prisma.Decimal;
  previousOutstanding: Prisma.Decimal;
  advancePayment: Prisma.Decimal;
  amountPaid: Prisma.Decimal;
  remainingBalance: Prisma.Decimal;
  paymentDate: Date;
  paymentReference: string | null;
  paymentStatus: string;
  notes: string | null;
  farmer?: { farmerCode: string; fullName: string; villageName: string };
  cropSeason?: { code: string } | null;
  transactions?: Array<{
    id: string;
    transactionType: string;
    amount: Prisma.Decimal;
    paymentMode: string;
    referenceNumber: string;
    transactionDate: Date;
    remarks: string | null;
  }>;
}) {
  return {
    id: p.id,
    paymentCode: p.paymentCode,
    farmerId: p.farmerId,
    farmerCode: p.farmer?.farmerCode,
    farmerName: p.farmer?.fullName,
    villageName: p.farmer?.villageName,
    cropSeasonId: p.cropSeasonId,
    seasonCode: p.cropSeason?.code ?? null,
    sugarcaneQuantity: Number(new Prisma.Decimal(p.sugarcaneQuantity).toFixed(3)),
    ratePerTonne: Number(new Prisma.Decimal(p.ratePerTonne).toFixed(2)),
    totalPayable: Number(new Prisma.Decimal(p.totalPayable).toFixed(2)),
    previousOutstanding: Number(new Prisma.Decimal(p.previousOutstanding).toFixed(2)),
    advancePayment: Number(new Prisma.Decimal(p.advancePayment).toFixed(2)),
    amountPaid: Number(new Prisma.Decimal(p.amountPaid).toFixed(2)),
    remainingBalance: Number(new Prisma.Decimal(p.remainingBalance).toFixed(2)),
    paymentDate: p.paymentDate.toISOString().slice(0, 10),
    paymentReference: p.paymentReference,
    paymentStatus: p.paymentStatus,
    notes: p.notes,
    transactions: p.transactions?.map((t) => ({
      ...t,
      amount: Number(new Prisma.Decimal(t.amount).toFixed(2)),
      transactionDate: t.transactionDate.toISOString(),
    })),
  };
}

// GET /api/payments
router.get('/', requirePermission('payments:read'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';

    const where: Prisma.PaymentWhereInput = {};
    if (status && ['PENDING', 'PARTIAL', 'PAID', 'OVERDUE'].includes(status)) {
      where.paymentStatus = status as 'PENDING' | 'PARTIAL' | 'PAID' | 'OVERDUE';
    }
    if (search) {
      where.OR = [
        { paymentCode: { contains: search, mode: 'insensitive' } },
        { paymentReference: { contains: search, mode: 'insensitive' } },
        { farmer: { fullName: { contains: search, mode: 'insensitive' } } },
        { farmer: { farmerCode: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [total, items, agg] = await Promise.all([
      prisma.payment.count({ where }),
      prisma.payment.findMany({
        where,
        include: {
          farmer: { select: { farmerCode: true, fullName: true, villageName: true } },
          cropSeason: { select: { code: true } },
          transactions: { orderBy: { transactionDate: 'desc' } },
        },
        orderBy: { paymentDate: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.payment.aggregate({
        where,
        _sum: {
          totalPayable: true,
          advancePayment: true,
          amountPaid: true,
          remainingBalance: true,
        },
      }),
    ]);

    res.json({
      data: items.map(serializePayment),
      totals: {
        totalPayable: Number(new Prisma.Decimal(agg._sum.totalPayable ?? 0).toFixed(2)),
        totalAdvance: Number(new Prisma.Decimal(agg._sum.advancePayment ?? 0).toFixed(2)),
        totalPaid: Number(new Prisma.Decimal(agg._sum.amountPaid ?? 0).toFixed(2)),
        totalPending: Number(new Prisma.Decimal(agg._sum.remainingBalance ?? 0).toFixed(2)),
      },
      pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/payments/:id
router.get(
  '/:id',
  requirePermission('payments:read'),
  validate({ params: uuidParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payment = await prisma.payment.findUnique({
        where: { id: String(req.params.id) },
        include: {
          farmer: { select: { farmerCode: true, fullName: true, villageName: true } },
          cropSeason: { select: { code: true } },
          transactions: { orderBy: { transactionDate: 'desc' } },
        },
      });
      if (!payment) throw new NotFoundError('Payment record not found');
      res.json({ data: serializePayment(payment) });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/payments (transactional creation with backend decimal validation)
router.post(
  '/',
  requirePermission('payments:write'),
  validate({ body: createPaymentBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body;
      const farmer = await prisma.farmer.findFirst({ where: { id: body.farmerId, deletedAt: null } });
      if (!farmer) throw new NotFoundError('Farmer not found');

      let calc;
      try {
        calc = calculatePaymentAmounts({
          sugarcaneQuantity: body.sugarcaneQuantity,
          ratePerTonne: body.ratePerTonne,
          previousOutstanding: body.previousOutstanding,
          advancePayment: body.advancePayment,
          amountPaid: body.amountPaid,
        });
      } catch (err) {
        throw new AppError(400, 'INVALID_PAYMENT_CALC', (err as Error).message);
      }

      const activeSeason = body.cropSeasonId
        ? await prisma.cropSeason.findUnique({ where: { id: body.cropSeasonId } })
        : await prisma.cropSeason.findFirst({ where: { status: 'ACTIVE' }, orderBy: { startDate: 'desc' } });

      const count = await prisma.payment.count();
      const paymentCode = `PAY-${String(count + 1).padStart(4, '0')}-${Date.now().toString().slice(-4)}`;
      const paymentRef = body.paymentReference ?? `REF-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;

      const created = await prisma.$transaction(async (tx) => {
        const payment = await tx.payment.create({
          data: {
            paymentCode,
            farmerId: farmer.id,
            cropSeasonId: activeSeason?.id ?? null,
            sugarcaneQuantity: calc.sugarcaneQuantity,
            ratePerTonne: calc.ratePerTonne,
            totalPayable: calc.totalPayable,
            previousOutstanding: calc.previousOutstanding,
            advancePayment: calc.advancePayment,
            amountPaid: calc.amountPaid,
            remainingBalance: calc.remainingBalance,
            paymentDate: new Date(body.paymentDate),
            paymentReference: paymentRef,
            paymentStatus: calc.paymentStatus,
            notes: body.notes ?? null,
            createdById: req.user!.id,
          },
          include: {
            farmer: { select: { farmerCode: true, fullName: true, villageName: true } },
            cropSeason: { select: { code: true } },
            transactions: true,
          },
        });

        if (calc.advancePayment.gt(0)) {
          await tx.paymentTransaction.create({
            data: {
              paymentId: payment.id,
              farmerId: farmer.id,
              transactionType: 'ADVANCE',
              amount: calc.advancePayment,
              paymentMode: body.paymentMode,
              referenceNumber: `${paymentRef}-ADV`,
              transactionDate: new Date(body.paymentDate),
              remarks: 'Initial advance recorded with payment bill',
              recordedById: req.user!.id,
            },
          });
        }
        if (calc.amountPaid.gt(0)) {
          await tx.paymentTransaction.create({
            data: {
              paymentId: payment.id,
              farmerId: farmer.id,
              transactionType: calc.remainingBalance.lte(0) ? 'FINAL_SETTLEMENT' : 'INSTALLMENT',
              amount: calc.amountPaid,
              paymentMode: body.paymentMode,
              referenceNumber: `${paymentRef}-PAY`,
              transactionDate: new Date(body.paymentDate),
              remarks: 'Initial payment disbursement',
              recordedById: req.user!.id,
            },
          });
        }

        return payment;
      });

      await logAudit({
        userId: req.user!.id,
        userEmail: req.user!.email,
        userRole: req.user!.role,
        action: 'PAYMENT_CREATED',
        entityType: 'payment',
        entityId: created.id,
        details: {
          paymentCode: created.paymentCode,
          farmerCode: farmer.farmerCode,
          totalPayable: calc.totalPayable.toFixed(2),
          remainingBalance: calc.remainingBalance.toFixed(2),
        },
        ipAddress: req.ip,
      });

      res.status(201).json({ data: serializePayment(created) });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/payments/:id/transactions (transactional ledger entry)
router.post(
  '/:id/transactions',
  requirePermission('payments:write'),
  validate({ params: uuidParamSchema, body: addPaymentTransactionBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body;
      const result = await prisma.$transaction(async (tx) => {
        const payment = await tx.payment.findUnique({ where: { id: String(req.params.id) } });
        if (!payment) throw new NotFoundError('Payment record not found');

        const amountDec = new Prisma.Decimal(body.amount).toDecimalPlaces(2);
        const newAdvance =
          body.transactionType === 'ADVANCE' ? payment.advancePayment.plus(amountDec) : payment.advancePayment;
        const newPaid =
          body.transactionType !== 'ADVANCE' ? payment.amountPaid.plus(amountDec) : payment.amountPaid;

        const recalc = calculatePaymentAmounts({
          sugarcaneQuantity: payment.sugarcaneQuantity,
          ratePerTonne: payment.ratePerTonne,
          previousOutstanding: payment.previousOutstanding,
          advancePayment: newAdvance,
          amountPaid: newPaid,
        });

        await tx.paymentTransaction.create({
          data: {
            paymentId: payment.id,
            farmerId: payment.farmerId,
            transactionType: body.transactionType,
            amount: amountDec,
            paymentMode: body.paymentMode,
            referenceNumber: body.referenceNumber,
            transactionDate: body.transactionDate ? new Date(body.transactionDate) : new Date(),
            remarks: body.remarks ?? null,
            recordedById: req.user!.id,
          },
        });

        return tx.payment.update({
          where: { id: payment.id },
          data: {
            advancePayment: recalc.advancePayment,
            amountPaid: recalc.amountPaid,
            remainingBalance: recalc.remainingBalance,
            paymentStatus: recalc.paymentStatus,
            paymentReference: body.referenceNumber,
          },
          include: {
            farmer: { select: { farmerCode: true, fullName: true, villageName: true } },
            cropSeason: { select: { code: true } },
            transactions: { orderBy: { transactionDate: 'desc' } },
          },
        });
      });

      await logAudit({
        userId: req.user!.id,
        userEmail: req.user!.email,
        userRole: req.user!.role,
        action: 'PAYMENT_TRANSACTION_RECORDED',
        entityType: 'payment',
        entityId: result.id,
        details: {
          paymentCode: result.paymentCode,
          transactionType: body.transactionType,
          amount: body.amount,
          remainingBalance: result.remainingBalance.toFixed(2),
        },
        ipAddress: req.ip,
      });

      res.status(201).json({ data: serializePayment(result) });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

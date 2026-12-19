import { Prisma } from '@prisma/client';

export function toDecimal(value: string | number | Prisma.Decimal): Prisma.Decimal {
  return new Prisma.Decimal(value);
}

/**
 * Net Weight = Gross Weight - Tare Weight (exact Decimal math, 3 decimal places for metric tonnes).
 * Rejects negative or non-positive gross/net weights.
 */
export function calculateWeighmentNetWeight(
  grossWeight: string | number | Prisma.Decimal,
  tareWeight: string | number | Prisma.Decimal
): { gross: Prisma.Decimal; tare: Prisma.Decimal; net: Prisma.Decimal } {
  const gross = new Prisma.Decimal(grossWeight).toDecimalPlaces(3, Prisma.Decimal.ROUND_HALF_UP);
  const tare = new Prisma.Decimal(tareWeight).toDecimalPlaces(3, Prisma.Decimal.ROUND_HALF_UP);

  if (gross.lte(0)) {
    throw new Error('Gross weight must be greater than zero.');
  }
  if (tare.lt(0)) {
    throw new Error('Tare weight cannot be negative.');
  }

  const net = gross.minus(tare).toDecimalPlaces(3, Prisma.Decimal.ROUND_HALF_UP);
  if (net.lt(0)) {
    throw new Error('Net weight cannot be negative (gross weight must be >= tare weight).');
  }

  return { gross, tare, net };
}

export type DerivedPaymentStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'OVERDUE';

/**
 * Total Payable = Sugarcane Quantity × Rate Per Tonne
 * Remaining Balance = Total Payable + Previous Outstanding - Advance Payment - Amount Paid
 * All arithmetic performed strictly using Prisma.Decimal (never IEEE 754 floats).
 */
export function calculatePaymentAmounts(params: {
  sugarcaneQuantity: string | number | Prisma.Decimal;
  ratePerTonne: string | number | Prisma.Decimal;
  previousOutstanding?: string | number | Prisma.Decimal;
  advancePayment?: string | number | Prisma.Decimal;
  amountPaid?: string | number | Prisma.Decimal;
  overdue?: boolean;
}) {
  const qty = new Prisma.Decimal(params.sugarcaneQuantity).toDecimalPlaces(3, Prisma.Decimal.ROUND_HALF_UP);
  const rate = new Prisma.Decimal(params.ratePerTonne).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  const prevOut = new Prisma.Decimal(params.previousOutstanding ?? 0).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  const advance = new Prisma.Decimal(params.advancePayment ?? 0).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  const paid = new Prisma.Decimal(params.amountPaid ?? 0).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

  if (qty.lte(0)) throw new Error('Sugarcane quantity must be greater than zero.');
  if (rate.lt(0)) throw new Error('Rate per tonne cannot be negative.');
  if (prevOut.lt(0)) throw new Error('Previous outstanding cannot be negative.');
  if (advance.lt(0)) throw new Error('Advance payment cannot be negative.');
  if (paid.lt(0)) throw new Error('Amount paid cannot be negative.');

  const totalPayable = qty.mul(rate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  const remainingBalance = totalPayable
    .plus(prevOut)
    .minus(advance)
    .minus(paid)
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

  let status: DerivedPaymentStatus;
  if (remainingBalance.lte(0)) {
    status = 'PAID';
  } else if (advance.gt(0) || paid.gt(0)) {
    status = params.overdue ? 'OVERDUE' : 'PARTIAL';
  } else {
    status = params.overdue ? 'OVERDUE' : 'PENDING';
  }

  return {
    sugarcaneQuantity: qty,
    ratePerTonne: rate,
    totalPayable,
    previousOutstanding: prevOut,
    advancePayment: advance,
    amountPaid: paid,
    remainingBalance,
    paymentStatus: status,
  };
}

export function formatMoney(val: Prisma.Decimal | null | undefined): string {
  return new Prisma.Decimal(val ?? 0).toFixed(2);
}

export function formatWeight(val: Prisma.Decimal | null | undefined): string {
  return new Prisma.Decimal(val ?? 0).toFixed(3);
}

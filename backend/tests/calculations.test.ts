import { describe, expect, it } from 'vitest';
import { calculatePaymentAmounts, calculateWeighmentNetWeight } from '../src/utils/calculations.js';
import { escapeCsvCell, toCsv } from '../src/utils/csv.js';

describe('Weighment Calculations (Decimal precision)', () => {
  it('calculates net weight accurately (Gross - Tare)', () => {
    const res = calculateWeighmentNetWeight('24.550', '8.225');
    expect(res.gross.toFixed(3)).toBe('24.550');
    expect(res.tare.toFixed(3)).toBe('8.225');
    expect(res.net.toFixed(3)).toBe('16.325');
  });

  it('prevents negative net weight when tare exceeds gross', () => {
    expect(() => calculateWeighmentNetWeight(10, 12.5)).toThrow(/negative/i);
  });

  it('rejects zero or negative gross weight and negative tare weight', () => {
    expect(() => calculateWeighmentNetWeight(0, 0)).toThrow();
    expect(() => calculateWeighmentNetWeight(15, -1)).toThrow();
  });
});

describe('Payment Calculations (Exact Decimal INR)', () => {
  it('calculates Total Payable and Remaining Balance correctly without float drift', () => {
    const res = calculatePaymentAmounts({
      sugarcaneQuantity: '34.800',
      ratePerTonne: '3150.00',
      previousOutstanding: '5000.00',
      advancePayment: '25000.00',
      amountPaid: '30000.00',
    });
    // 34.8 * 3150 = 109620.00
    // 109620 + 5000 - 25000 - 30000 = 59620.00
    expect(res.totalPayable.toFixed(2)).toBe('109620.00');
    expect(res.remainingBalance.toFixed(2)).toBe('59620.00');
    expect(res.paymentStatus).toBe('PARTIAL');
  });

  it('marks payment as PAID when remaining balance reaches 0', () => {
    const res = calculatePaymentAmounts({
      sugarcaneQuantity: '10',
      ratePerTonne: '3150',
      advancePayment: '10000',
      amountPaid: '21500',
    });
    expect(res.remainingBalance.toFixed(2)).toBe('0.00');
    expect(res.paymentStatus).toBe('PAID');
  });

  it('marks payment as PENDING when no advance or payment has been made', () => {
    const res = calculatePaymentAmounts({
      sugarcaneQuantity: '14.6',
      ratePerTonne: '3150',
    });
    expect(res.totalPayable.toFixed(2)).toBe('45990.00');
    expect(res.remainingBalance.toFixed(2)).toBe('45990.00');
    expect(res.paymentStatus).toBe('PENDING');
  });

  it('handles fractional decimal quantities precisely (0.1 + 0.2 style test)', () => {
    const res = calculatePaymentAmounts({
      sugarcaneQuantity: '0.300',
      ratePerTonne: '3333.33',
    });
    expect(res.totalPayable.toFixed(2)).toBe('1000.00');
  });
});

describe('CSV Injection Protection', () => {
  it('neutralizes formula prefixes in exported CSV cells', () => {
    expect(escapeCsvCell('=CMD|calc')).toBe("'=CMD|calc");
    expect(escapeCsvCell('+1+2')).toBe("'+1+2");
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    const csv = toCsv(['Name', 'Note'], [['Ajay Bhosale', '=SUM(1,2)']]);
    expect(csv).toContain("'=SUM(1,2)");
  });
});

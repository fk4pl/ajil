import type { InvoiceWithDetails } from '../../invoicing/repositories/invoice.repository';
import { oldestOverdueDays } from './overdue';

const today = new Date('2026-12-16T12:00:00Z');
const daysAgo = (days: number) => new Date(today.getTime() - days * 24 * 60 * 60 * 1000);

function invoice(
  amount: number,
  dueDate: Date,
  paid: number[] = [],
  returnCredits: number[] = [],
): InvoiceWithDetails {
  return {
    id: 'inv',
    number: 'INV-1',
    orderId: 'o1',
    workshopId: 'w1',
    issueDate: daysAgo(60),
    dueDate,
    amount,
    createdById: 'u1',
    createdAt: daysAgo(60),
    lines: [],
    allocations: paid.map((p, i) => ({
      id: `a${i}`,
      paymentId: 'p',
      invoiceId: 'inv',
      amount: p,
      createdAt: today,
    })),
    returnCredits: returnCredits.map((c, i) => ({
      id: `rc${i}`,
      returnId: 'r',
      invoiceId: 'inv',
      amount: c,
      createdAt: today,
    })),
  };
}

describe('Oldest overdue days (credit check input)', () => {
  it('returns the days of the oldest overdue open invoice', () => {
    const invoices = [invoice(1_000, daysAgo(5)), invoice(1_000, daysAgo(30), [200])];
    expect(oldestOverdueDays(invoices, today)).toBe(30);
  });

  it('ignores fully paid invoices even if their due date has passed', () => {
    expect(oldestOverdueDays([invoice(1_000, daysAgo(40), [1_000])], today)).toBe(0);
  });

  it('ignores an overdue invoice that was covered by return credit', () => {
    expect(oldestOverdueDays([invoice(1_000, daysAgo(40), [400], [600])], today)).toBe(0);
  });

  it('returns 0 when invoices are not due yet', () => {
    expect(oldestOverdueDays([invoice(1_000, daysAgo(-2))], today)).toBe(0);
  });
});

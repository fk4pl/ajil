import { ReturnStatus } from '@prisma/client';
import type { InvoiceWithDetails } from '../../invoicing/repositories/invoice.repository';
import { oldestOverdueDays } from './overdue';

const today = new Date('2026-12-16T12:00:00Z');
const daysAgo = (days: number) => new Date(today.getTime() - days * 24 * 60 * 60 * 1000);

function invoice(
  amount: number,
  dueDate: Date,
  paid: number[] = [],
  returns: { status: ReturnStatus; amounts: number[] }[] = [],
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
    returns: returns.map((r, i) => ({
      id: `r${i}`,
      invoiceId: 'inv',
      workshopId: 'w1',
      status: r.status,
      reason: 'x',
      requestedById: 'u1',
      createdAt: today,
      decidedById: null,
      decidedAt: null,
      rejectionReason: null,
      receivedById: null,
      receivedAt: null,
      lines: r.amounts.map((amount, j) => ({
        id: `rl${j}`,
        returnId: `r${i}`,
        invoiceLineId: 'il',
        quantity: 1,
        amount,
      })),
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

  it('returns 0 when invoices are not due yet', () => {
    expect(oldestOverdueDays([invoice(1_000, daysAgo(-2))], today)).toBe(0);
  });
});

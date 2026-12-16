import { DomainError } from '../../shared/domain/domain-error';
import { Invoice, InvoiceStatus, type InvoiceData } from './invoice';

const now = new Date('2026-12-16T12:00:00Z');
const daysFromNow = (days: number) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

function invoice(
  amount: number,
  dueInDays: number,
  paid: number[] = [],
  returns: { status: string; amounts: number[] }[] = [],
): Invoice {
  const data: InvoiceData = {
    id: 'inv',
    number: 'INV-00001',
    workshopId: 'w1',
    issueDate: daysFromNow(dueInDays - 30),
    dueDate: daysFromNow(dueInDays),
    amount,
    allocations: paid.map((p) => ({ amount: p })),
    returns: returns.map((r) => ({
      status: r.status,
      lines: r.amounts.map((a) => ({ amount: a })),
    })),
  };
  return Invoice.from(data);
}

describe('Invoice (derived open amount and status)', () => {
  describe('open amount', () => {
    it('subtracts payment allocations and received return credits from the amount', () => {
      const inv = invoice(10_000, 10, [3_000], [{ status: 'RECEIVED', amounts: [1_000, 500] }]);
      expect(inv.paidAmount.toKurus()).toBe(3_000);
      expect(inv.returnedAmount.toKurus()).toBe(1_500);
      expect(inv.openAmount.toKurus()).toBe(5_500);
    });

    it('ignores returns that are requested, approved or rejected but not received', () => {
      const inv = invoice(
        10_000,
        10,
        [],
        [
          { status: 'REQUESTED', amounts: [100] },
          { status: 'APPROVED', amounts: [200] },
          { status: 'REJECTED', amounts: [300] },
        ],
      );
      expect(inv.openAmount.toKurus()).toBe(10_000);
    });

    it('never goes below zero when a return arrives after full payment', () => {
      const inv = invoice(10_000, 10, [10_000], [{ status: 'RECEIVED', amounts: [2_000] }]);
      expect(inv.openAmount.toKurus()).toBe(0);
    });
  });

  describe('status', () => {
    it('is OPEN when nothing is paid and the due date has not passed', () => {
      expect(invoice(10_000, 5).status(now)).toBe(InvoiceStatus.OPEN);
    });

    it('is PARTIALLY_PAID after a partial payment before the due date', () => {
      expect(invoice(10_000, 5, [4_000]).status(now)).toBe(InvoiceStatus.PARTIALLY_PAID);
    });

    it('is PAID when the open amount is zero, even after the due date', () => {
      expect(invoice(10_000, -20, [6_000, 4_000]).status(now)).toBe(InvoiceStatus.PAID);
    });

    it('is OVERDUE when money is still open after the due date', () => {
      const inv = invoice(10_000, -3, [4_000]);
      expect(inv.status(now)).toBe(InvoiceStatus.OVERDUE);
      expect(inv.overdueDays(now)).toBe(3);
    });

    it('has zero overdue days while it is not overdue', () => {
      expect(invoice(10_000, 2).overdueDays(now)).toBe(0);
      expect(invoice(10_000, -2, [10_000]).overdueDays(now)).toBe(0);
    });
  });

  describe('due date', () => {
    it('is the issue date plus the payment term', () => {
      const issued = new Date('2026-12-01T09:30:00Z');
      expect(Invoice.dueDateFor(issued, 30)).toEqual(new Date('2026-12-31T09:30:00Z'));
    });

    it('refuses a negative payment term', () => {
      expect(() => Invoice.dueDateFor(now, -1)).toThrow(DomainError);
    });
  });
});

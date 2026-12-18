import type { InvoiceData } from '../../invoicing/domain/invoice';
import { Money } from '../../shared/domain/money';
import { balanceTotals, overdueSummary } from './receivables';

const now = new Date('2026-12-18T07:00:00Z');

const invoice = (id: string, dueDate: string, paid = 0, returned = 0): InvoiceData => ({
  id,
  number: id,
  workshopId: 'w1',
  issueDate: new Date('2026-11-01T07:00:00Z'),
  dueDate: new Date(dueDate),
  amount: 10_000,
  allocations: paid ? [{ amount: paid }] : [],
  returnCredits: returned ? [{ amount: returned }] : [],
});

describe('Receivables summary', () => {
  it('adds up only the open amount of overdue invoices', () => {
    const summary = overdueSummary(
      [
        invoice('overdue-partly-paid', '2026-12-01T07:00:00Z', 4_000),
        invoice('overdue-with-return', '2026-12-10T07:00:00Z', 0, 1_000),
        invoice('overdue-but-paid', '2026-12-05T07:00:00Z', 10_000),
        invoice('not-due-yet', '2026-12-25T07:00:00Z'),
      ],
      now,
    );
    expect(summary.overdueAmount.toKurus()).toBe(6_000 + 9_000);
    expect(summary.overdueInvoiceCount).toBe(2);
  });

  it('keeps advances apart from the receivables', () => {
    const totals = balanceTotals([
      Money.fromKurus(50_000),
      Money.fromKurus(-6_000),
      Money.fromKurus(20_000),
      Money.ZERO,
    ]);
    expect(totals.receivables.toKurus()).toBe(70_000);
    expect(totals.advances.toKurus()).toBe(6_000);
  });
});

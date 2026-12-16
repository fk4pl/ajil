import type { InvoiceWithDetails } from '../../invoicing/repositories/invoice.repository';
import { Money } from '../../shared/domain/money';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * open amount = amount − payment allocations − credits of RECEIVED returns.
 * (Phase 2 may move this into an Invoice domain class; the rule is the same.)
 */
export function openAmountOf(invoice: InvoiceWithDetails): Money {
  const paid = Money.sum(invoice.allocations.map((a) => Money.fromKurus(a.amount)));
  const returned = Money.sum(
    invoice.returns
      .filter((r) => r.status === 'RECEIVED')
      .flatMap((r) => r.lines)
      .map((line) => Money.fromKurus(line.amount)),
  );
  return Money.fromKurus(invoice.amount).subtract(paid).subtract(returned);
}

/** Whole days the oldest still-open invoice is past its due date; 0 if none is overdue. */
export function oldestOverdueDays(invoices: InvoiceWithDetails[], today: Date): number {
  let oldest = 0;
  for (const invoice of invoices) {
    if (!openAmountOf(invoice).isPositive()) continue;
    const days = Math.floor((today.getTime() - invoice.dueDate.getTime()) / MS_PER_DAY);
    oldest = Math.max(oldest, days);
  }
  return oldest;
}

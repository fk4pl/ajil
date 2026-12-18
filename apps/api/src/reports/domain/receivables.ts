import { Invoice, InvoiceStatus, type InvoiceData } from '../../invoicing/domain/invoice';
import { Money } from '../../shared/domain/money';

export interface OverdueSummary {
  overdueAmount: Money;
  overdueInvoiceCount: number;
}

/**
 * Total open amount of overdue invoices. The open amount and the status come
 * from the Invoice domain class (payments, advances and return credits included),
 * exactly as on the invoice screens and in the reminders.
 */
export function overdueSummary(invoices: InvoiceData[], now: Date): OverdueSummary {
  const overdue = invoices
    .map((data) => Invoice.from(data))
    .filter((invoice) => invoice.status(now) === InvoiceStatus.OVERDUE);
  return {
    overdueAmount: Money.sum(overdue.map((invoice) => invoice.openAmount)),
    overdueInvoiceCount: overdue.length,
  };
}

export interface BalanceTotals {
  /** What the workshops owe: the sum of the positive ledger balances. */
  receivables: Money;
  /** Advances held for workshops: the sum of the negative balances, as a positive amount. */
  advances: Money;
}

/** A workshop with an advance must not reduce what the others owe, so the two are kept apart. */
export function balanceTotals(balances: Money[]): BalanceTotals {
  return {
    receivables: Money.sum(balances.filter((b) => b.isPositive())),
    advances: Money.sum(balances.filter((b) => b.isNegative())).abs(),
  };
}

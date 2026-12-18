// Where the credit of a received return goes. Allocating the credit to
// invoices works like a payment (payments/domain), so the same
// PaymentAllocationStrategy (FIFO) decides the order of the other invoices.
import { Money } from '../../shared/domain/money';
import type {
  AllocationPlan,
  OpenInvoice,
  PaymentAllocationStrategy,
  PlannedAllocation,
} from '../../payments/domain/payment-allocation-strategy';

/** A return as far as its unused credit is concerned (amounts in kuruş). */
export interface ReturnCreditAmounts {
  status: string;
  lines: readonly { amount: number }[];
  allocations: readonly { amount: number }[];
}

/**
 * The part of a received return's credit that has not been applied to an
 * invoice yet: workshop credit, like a payment advance. Never stored; a
 * return that is not RECEIVED has no credit at all.
 */
export function unusedReturnCredit(ret: ReturnCreditAmounts): Money {
  if (ret.status !== 'RECEIVED') return Money.ZERO;
  const total = Money.sum(ret.lines.map((line) => Money.fromKurus(line.amount)));
  const used = Money.sum(ret.allocations.map((a) => Money.fromKurus(a.amount)));
  return total.subtract(used);
}

/**
 * Plans the credit of a return that has just been received: its own invoice
 * first (up to that invoice's open amount), then the other open invoices in
 * the order the strategy chooses. Whatever is left is the remainder (unused
 * credit, applied to the next invoices on delivery).
 */
export function planReturnCredit(
  credit: Money,
  ownInvoiceId: string,
  openInvoices: readonly OpenInvoice[],
  strategy: PaymentAllocationStrategy,
): AllocationPlan {
  const allocations: PlannedAllocation[] = [];
  let remaining = credit;

  const own = openInvoices.find((invoice) => invoice.invoiceId === ownInvoiceId);
  if (own && own.openAmount.isPositive() && remaining.isPositive()) {
    const share = Money.min(remaining, own.openAmount);
    allocations.push({ invoiceId: own.invoiceId, amount: share });
    remaining = remaining.subtract(share);
  }

  const others = openInvoices.filter((invoice) => invoice.invoiceId !== ownInvoiceId);
  if (remaining.isPositive()) {
    const rest = strategy.allocate(remaining, others);
    allocations.push(...rest.allocations);
    remaining = rest.remainder;
  }
  return { allocations, remainder: remaining };
}

// Pattern: Strategy, see docs/DESIGN.md
import { DomainError } from '../../shared/domain/domain-error';
import { Money } from '../../shared/domain/money';
import type {
  AllocationPlan,
  OpenInvoice,
  PaymentAllocationStrategy,
  PlannedAllocation,
} from './payment-allocation-strategy';

/**
 * First in, first out: the invoice with the oldest due date is paid first.
 * Ties are broken by issue date and then invoice number, so the result is
 * always the same for the same input. Whatever is left after every open
 * invoice is covered is returned as the remainder (workshop credit).
 */
export class FifoAllocationStrategy implements PaymentAllocationStrategy {
  allocate(amount: Money, openInvoices: readonly OpenInvoice[]): AllocationPlan {
    if (!amount.isPositive()) {
      throw new DomainError(
        'INVALID_ALLOCATION_AMOUNT',
        `Only a positive amount can be allocated, got ${amount.toString()}.`,
      );
    }

    const allocations: PlannedAllocation[] = [];
    let remaining = amount;
    for (const invoice of oldestFirst(openInvoices)) {
      if (remaining.isZero()) break;
      if (!invoice.openAmount.isPositive()) continue; // already paid
      const share = Money.min(remaining, invoice.openAmount);
      allocations.push({ invoiceId: invoice.invoiceId, amount: share });
      remaining = remaining.subtract(share);
    }
    return { allocations, remainder: remaining };
  }
}

/** A sorted copy; the caller's array is not changed. */
function oldestFirst(invoices: readonly OpenInvoice[]): OpenInvoice[] {
  return [...invoices].sort(
    (a, b) =>
      a.dueDate.getTime() - b.dueDate.getTime() ||
      a.issueDate.getTime() - b.issueDate.getTime() ||
      a.number.localeCompare(b.number),
  );
}

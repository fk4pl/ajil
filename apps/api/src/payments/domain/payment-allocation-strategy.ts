// Pattern: Strategy, see docs/DESIGN.md
//
// Decides how a payment (or an unused advance) is spread over a workshop's
// open invoices. PaymentService only knows this interface; the concrete rule
// (FIFO today) is chosen in payments.module.ts.
import type { Money } from '../../shared/domain/money';

/** Injection token for the strategy that PaymentService uses. */
export const PAYMENT_ALLOCATION_STRATEGY = Symbol('PAYMENT_ALLOCATION_STRATEGY');

/** An invoice that can receive money, with what is still unpaid on it. */
export interface OpenInvoice {
  invoiceId: string;
  number: string;
  issueDate: Date;
  dueDate: Date;
  openAmount: Money;
}

/** One part of the money assigned to one invoice. */
export interface PlannedAllocation {
  invoiceId: string;
  amount: Money;
}

/** The result: which invoice gets how much, and what is left over (advance). */
export interface AllocationPlan {
  allocations: PlannedAllocation[];
  remainder: Money;
}

export interface PaymentAllocationStrategy {
  /** Must not change its input and never allocate more than an invoice's open amount. */
  allocate(amount: Money, openInvoices: readonly OpenInvoice[]): AllocationPlan;
}

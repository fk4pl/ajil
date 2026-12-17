import { Money } from '../../shared/domain/money';

/** A payment as far as its unused part is concerned (amounts in kuruş). */
export interface PaymentAmounts {
  amount: number;
  allocations: readonly { amount: number }[];
}

/**
 * The part of a payment that has not been allocated to an invoice yet: the
 * workshop's advance. It is never stored; it is calculated from the rows.
 */
export function unallocatedAmount(payment: PaymentAmounts): Money {
  const allocated = Money.sum(payment.allocations.map((a) => Money.fromKurus(a.amount)));
  return Money.fromKurus(payment.amount).subtract(allocated);
}

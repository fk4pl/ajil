import { availableCredit } from '../../credit/domain/credit-rule';
import { Money } from '../../shared/domain/money';

/** A workshop is "near its limit" once its exposure reaches this share of the limit. */
export const NEAR_LIMIT_USAGE_PERCENT = 80;

export interface CreditUsageInput {
  creditLimit: Money;
  /** SUM of the workshop's ledger entries (negative = advance). */
  ledgerBalance: Money;
  approvedNotDelivered: Money;
}

export interface CreditUsage {
  /** Same formula as the credit check: ledger balance + approved, not delivered orders. */
  exposure: Money;
  available: Money;
  /** exposure / limit, as a whole percentage (rounded down, never below 0). */
  usagePercent: number;
  nearLimit: boolean;
}

/** How much of its credit limit a workshop is using. Integer arithmetic only. */
export function creditUsage(input: CreditUsageInput): CreditUsage {
  const exposure = input.ledgerBalance.add(input.approvedNotDelivered);
  const limit = input.creditLimit.toKurus();
  const used = Math.max(0, exposure.toKurus());

  let usagePercent: number;
  if (limit > 0) usagePercent = Math.floor((used * 100) / limit);
  else usagePercent = used > 0 ? 100 : 0;

  return {
    exposure,
    available: availableCredit({ creditLimit: input.creditLimit, exposure }),
    usagePercent,
    // Compared as integers (used * 100 >= limit * 80), so no rounding is involved.
    nearLimit: used > 0 && used * 100 >= limit * NEAR_LIMIT_USAGE_PERCENT,
  };
}

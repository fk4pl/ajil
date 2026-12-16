// Pattern: Strategy, see docs/DESIGN.md
//
// Each credit rule is a separate class with the same interface. The approval
// service runs a list of rules without knowing what each one checks, so a new
// rule can be added without changing existing code (Open/Closed).
import type { WorkshopStatus } from '@prisma/client';
import { Money } from '../../shared/domain/money';

/** Injection token for the ordered list of credit rules. */
export const CREDIT_RULES = Symbol('CREDIT_RULES');

/** Everything a rule may look at. Built once per check by CreditApprovalService. */
export interface CreditCheckContext {
  workshopStatus: WorkshopStatus;
  creditLimit: Money;
  /** Ledger balance + approved orders that are not delivered yet. */
  exposure: Money;
  orderTotal: Money;
  /** Days the oldest unpaid invoice is past its due date (0 if none is overdue). */
  oldestOverdueDays: number;
  /** From the active credit policy. */
  maxOverdueDaysBeforeHold: number;
}

/** The outcome of one rule, stored in the order's credit check snapshot. */
export interface RuleResult {
  rule: string;
  passed: boolean;
  message: string;
}

export interface CreditRule {
  readonly name: string;
  evaluate(context: CreditCheckContext): RuleResult;
}

/** available = credit limit − exposure (may be negative). */
export function availableCredit(
  context: Pick<CreditCheckContext, 'creditLimit' | 'exposure'>,
): Money {
  return context.creditLimit.subtract(context.exposure);
}

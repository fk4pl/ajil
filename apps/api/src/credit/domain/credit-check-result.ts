import { availableCredit, CreditCheckContext, RuleResult } from './credit-rule';

/**
 * Values at decision time, stored as JSON on the order (Order.creditCheckSnapshot)
 * so every approval or rejection can be explained later. Amounts are kuruş.
 */
export interface CreditCheckSnapshot {
  checkedAt: string;
  policyVersion: number;
  limit: number;
  exposure: number;
  available: number;
  orderTotal: number;
  oldestOverdueDays: number;
  maxOverdueDaysBeforeHold: number;
  rules: RuleResult[];
  [key: string]: unknown;
}

/** The outcome of running every credit rule against one context. */
export class CreditCheckResult {
  constructor(
    readonly context: CreditCheckContext,
    readonly ruleResults: RuleResult[],
    readonly policyVersion: number,
    readonly checkedAt: Date = new Date(),
  ) {}

  get approved(): boolean {
    return this.ruleResults.every((result) => result.passed);
  }

  /** Message of the first failed rule; null if every rule passed. */
  get rejectionReason(): string | null {
    return this.ruleResults.find((result) => !result.passed)?.message ?? null;
  }

  toSnapshot(): CreditCheckSnapshot {
    return {
      checkedAt: this.checkedAt.toISOString(),
      policyVersion: this.policyVersion,
      limit: this.context.creditLimit.toKurus(),
      exposure: this.context.exposure.toKurus(),
      available: availableCredit(this.context).toKurus(),
      orderTotal: this.context.orderTotal.toKurus(),
      oldestOverdueDays: this.context.oldestOverdueDays,
      maxOverdueDaysBeforeHold: this.context.maxOverdueDaysBeforeHold,
      rules: this.ruleResults,
    };
  }
}

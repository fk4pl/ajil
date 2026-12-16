// Pattern: Strategy, see docs/DESIGN.md
import { CreditCheckContext, CreditRule, RuleResult } from '../credit-rule';

/** Fails if an unpaid invoice is overdue by more than the policy allows. */
export class OverdueInvoiceRule implements CreditRule {
  readonly name = 'OverdueInvoiceRule';

  evaluate(context: CreditCheckContext): RuleResult {
    const { oldestOverdueDays, maxOverdueDaysBeforeHold } = context;
    const passed = oldestOverdueDays <= maxOverdueDaysBeforeHold;
    return {
      rule: this.name,
      passed,
      message: passed
        ? `No invoice is overdue by more than ${maxOverdueDaysBeforeHold} days.`
        : `An invoice is ${oldestOverdueDays} days overdue (maximum allowed: ${maxOverdueDaysBeforeHold} days).`,
    };
  }
}

// Pattern: Strategy, see docs/DESIGN.md
import { availableCredit, CreditCheckContext, CreditRule, RuleResult } from '../credit-rule';

/** The order total must fit into the available credit (limit − exposure). */
export class CreditLimitRule implements CreditRule {
  readonly name = 'CreditLimitRule';

  evaluate(context: CreditCheckContext): RuleResult {
    const available = availableCredit(context);
    const passed = context.orderTotal.lessThanOrEqual(available);
    return {
      rule: this.name,
      passed,
      message: passed
        ? `Order total ${context.orderTotal} TRY fits into the available credit of ${available} TRY.`
        : `Order total ${context.orderTotal} TRY exceeds the available credit of ${available} TRY.`,
    };
  }
}

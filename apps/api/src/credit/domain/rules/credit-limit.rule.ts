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
        ? `Order total ${context.orderTotal.format()} fits into the available credit of ${available.format()}.`
        : `Order total ${context.orderTotal.format()} exceeds the available credit of ${available.format()}.`,
    };
  }
}

// Pattern: Strategy, see docs/DESIGN.md
import { WorkshopStatus } from '@prisma/client';
import { CreditCheckContext, CreditRule, RuleResult } from '../credit-rule';

/** Only an ACTIVE workshop may receive goods on credit (not ON_HOLD or BLOCKED). */
export class AccountStatusRule implements CreditRule {
  readonly name = 'AccountStatusRule';

  evaluate(context: CreditCheckContext): RuleResult {
    const passed = context.workshopStatus === WorkshopStatus.ACTIVE;
    return {
      rule: this.name,
      passed,
      message: passed
        ? 'Workshop account is active.'
        : `Workshop account is ${context.workshopStatus}; orders cannot be approved.`,
    };
  }
}

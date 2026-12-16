import { WorkshopStatus } from '@prisma/client';
import { Money } from '../../shared/domain/money';
import { CreditCheckResult } from './credit-check-result';
import { CreditCheckContext } from './credit-rule';

const context: CreditCheckContext = {
  workshopStatus: WorkshopStatus.ACTIVE,
  creditLimit: Money.fromKurus(50_000),
  exposure: Money.fromKurus(46_450),
  orderTotal: Money.fromKurus(6_800),
  oldestOverdueDays: 0,
  maxOverdueDaysBeforeHold: 15,
};

describe('CreditCheckResult', () => {
  it('is approved only when every rule passed', () => {
    const passed = { rule: 'A', passed: true, message: 'ok' };
    expect(new CreditCheckResult(context, [passed, passed], 1).approved).toBe(true);
    expect(
      new CreditCheckResult(context, [passed, { rule: 'B', passed: false, message: 'no' }], 1)
        .approved,
    ).toBe(false);
  });

  it('uses the message of the first failed rule as the rejection reason', () => {
    const result = new CreditCheckResult(
      context,
      [
        { rule: 'A', passed: true, message: 'ok' },
        { rule: 'B', passed: false, message: 'first failure' },
        { rule: 'C', passed: false, message: 'second failure' },
      ],
      1,
    );
    expect(result.rejectionReason).toBe('first failure');
  });

  it('has no rejection reason when approved', () => {
    expect(new CreditCheckResult(context, [], 1).rejectionReason).toBeNull();
  });

  it('builds a snapshot with limit, exposure, available, policy version and rule results', () => {
    const checkedAt = new Date('2026-12-16T10:00:00Z');
    const rules = [{ rule: 'CreditLimitRule', passed: false, message: 'too big' }];
    const snapshot = new CreditCheckResult(context, rules, 3, checkedAt).toSnapshot();
    expect(snapshot).toEqual({
      checkedAt: '2026-12-16T10:00:00.000Z',
      policyVersion: 3,
      limit: 50_000,
      exposure: 46_450,
      available: 3_550,
      orderTotal: 6_800,
      oldestOverdueDays: 0,
      maxOverdueDaysBeforeHold: 15,
      rules,
    });
  });
});

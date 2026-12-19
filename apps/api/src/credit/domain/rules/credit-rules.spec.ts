import { WorkshopStatus } from '@prisma/client';
import { Money } from '../../../shared/domain/money';
import { CreditCheckContext } from '../credit-rule';
import { AccountStatusRule } from './account-status.rule';
import { CreditLimitRule } from './credit-limit.rule';
import { OverdueInvoiceRule } from './overdue-invoice.rule';

/** A context where every rule passes; each test changes one value. */
function context(overrides: Partial<CreditCheckContext> = {}): CreditCheckContext {
  return {
    workshopStatus: WorkshopStatus.ACTIVE,
    creditLimit: Money.fromKurus(100_000),
    exposure: Money.fromKurus(40_000),
    orderTotal: Money.fromKurus(10_000),
    oldestOverdueDays: 0,
    maxOverdueDaysBeforeHold: 15,
    ...overrides,
  };
}

describe('AccountStatusRule', () => {
  const rule = new AccountStatusRule();

  it('passes for an ACTIVE workshop', () => {
    expect(rule.evaluate(context()).passed).toBe(true);
  });

  it.each([WorkshopStatus.ON_HOLD, WorkshopStatus.BLOCKED])(
    'fails for a workshop that is %s and names the status',
    (status) => {
      const result = rule.evaluate(context({ workshopStatus: status }));
      expect(result.passed).toBe(false);
      expect(result.message).toContain(status);
      expect(result.rule).toBe('AccountStatusRule');
    },
  );
});

describe('OverdueInvoiceRule', () => {
  const rule = new OverdueInvoiceRule();

  it('passes when no invoice is overdue', () => {
    expect(rule.evaluate(context({ oldestOverdueDays: 0 })).passed).toBe(true);
  });

  it('passes when the oldest overdue invoice is exactly at the policy maximum', () => {
    expect(rule.evaluate(context({ oldestOverdueDays: 15 })).passed).toBe(true);
  });

  it('fails when an invoice is overdue by more than the policy maximum', () => {
    const result = rule.evaluate(context({ oldestOverdueDays: 30 }));
    expect(result.passed).toBe(false);
    expect(result.message).toContain('30 days overdue');
    expect(result.message).toContain('15 days');
  });
});

describe('CreditLimitRule', () => {
  const rule = new CreditLimitRule();

  it('passes when the order total is below the available credit', () => {
    expect(rule.evaluate(context()).passed).toBe(true);
  });

  it('passes when the order total is exactly the available credit', () => {
    expect(rule.evaluate(context({ orderTotal: Money.fromKurus(60_000) })).passed).toBe(true);
  });

  it('fails when the order total exceeds the available credit by one kuruş', () => {
    const result = rule.evaluate(context({ orderTotal: Money.fromKurus(60_001) }));
    expect(result.passed).toBe(false);
    expect(result.message).toContain('₺600,01');
    expect(result.message).toContain('₺600,00');
  });

  it('fails when the exposure is already above the limit', () => {
    const result = rule.evaluate(
      context({ exposure: Money.fromKurus(120_000), orderTotal: Money.fromKurus(1) }),
    );
    expect(result.passed).toBe(false);
  });
});

import { WorkshopStatus, type CreditPolicy } from '@prisma/client';
import type {
  InvoiceRepository,
  InvoiceWithDetails,
} from '../invoicing/repositories/invoice.repository';
import type { LedgerEntryRepository } from '../ledger/repositories/ledger-entry.repository';
import { Money } from '../shared/domain/money';
import type { TransactionClient } from '../shared/persistence/transaction-runner';
import { CreditApprovalService } from './credit-approval.service';
import type { CreditCheckContext, CreditRule } from './domain/credit-rule';
import { AccountStatusRule } from './domain/rules/account-status.rule';
import { CreditLimitRule } from './domain/rules/credit-limit.rule';
import { OverdueInvoiceRule } from './domain/rules/overdue-invoice.rule';
import type {
  CreditAccountRepository,
  CreditAccountWithWorkshop,
} from './repositories/credit-account.repository';
import type { CreditPolicyRepository } from './repositories/credit-policy.repository';

const DAY = 24 * 60 * 60 * 1000;
const tx = {} as TransactionClient;

class FakeAccounts implements CreditAccountRepository {
  locked: string[] = [];
  constructor(public account: CreditAccountWithWorkshop | null) {}
  async findByWorkshopId() {
    return this.account;
  }
  async lockByWorkshopId(workshopId: string) {
    this.locked.push(workshopId);
    return this.account;
  }
  async findAll() {
    return this.account ? [this.account] : [];
  }
}

class FakePolicies implements CreditPolicyRepository {
  constructor(public policy: CreditPolicy | null) {}
  async findActive() {
    return this.policy;
  }
  async findAll() {
    return this.policy ? [{ ...this.policy, createdBy: { name: 'Admin' } }] : [];
  }
  async findLatest() {
    return this.policy;
  }
  async create(): Promise<never> {
    throw new Error('not used');
  }
}

class FakeLedger implements LedgerEntryRepository {
  constructor(public balance: number) {}
  async append(): Promise<never> {
    throw new Error('not used');
  }
  async balanceOf() {
    return this.balance;
  }
  async findByWorkshop() {
    return [];
  }
}

class FakeInvoices implements InvoiceRepository {
  constructor(public invoices: InvoiceWithDetails[] = []) {}
  async findById() {
    return null;
  }
  async findByWorkshop() {
    return this.invoices;
  }
  async findMany() {
    return [];
  }
  async findLatestNumber() {
    return null;
  }
  async create(): Promise<{ id: string }> {
    throw new Error('not used by the credit check');
  }
}

const account = (status: WorkshopStatus = WorkshopStatus.ACTIVE): CreditAccountWithWorkshop => ({
  id: 'acc-1',
  workshopId: 'w1',
  creditLimit: 100_000,
  paymentTermDays: 30,
  updatedAt: new Date(),
  workshop: { name: 'Test Garage', status },
});

const policy: CreditPolicy = {
  id: 'pol-2',
  version: 2,
  effectiveFrom: new Date(Date.now() - 10 * DAY),
  defaultPaymentTermDays: 30,
  maxOverdueDaysBeforeHold: 15,
  dueSoonReminderDays: 3,
  createdById: 'admin',
  createdAt: new Date(),
};

function overdueInvoice(daysOverdue: number): InvoiceWithDetails {
  return {
    id: 'inv-1',
    number: 'INV-1',
    orderId: 'o1',
    workshopId: 'w1',
    issueDate: new Date(),
    dueDate: new Date(Date.now() - daysOverdue * DAY - 1000),
    amount: 5_000,
    createdById: 'u',
    createdAt: new Date(),
    lines: [],
    allocations: [],
    returnCredits: [],
  };
}

const RULES = [new AccountStatusRule(), new OverdueInvoiceRule(), new CreditLimitRule()];

describe('CreditApprovalService', () => {
  let accounts: FakeAccounts;
  let ledger: FakeLedger;
  let invoices: FakeInvoices;
  let policies: FakePolicies;

  const service = (rules: CreditRule[] = RULES) =>
    new CreditApprovalService(rules, accounts, policies, ledger, invoices);

  const input = (orderTotal: number, approvedNotDelivered = 0) => ({
    workshopId: 'w1',
    orderTotal: Money.fromKurus(orderTotal),
    approvedNotDelivered: Money.fromKurus(approvedNotDelivered),
  });

  beforeEach(() => {
    accounts = new FakeAccounts(account());
    ledger = new FakeLedger(30_000);
    invoices = new FakeInvoices();
    policies = new FakePolicies(policy);
  });

  it('approves when the limit is sufficient and every rule passes', async () => {
    const result = await service().check(input(50_000, 20_000));
    expect(result.approved).toBe(true);
    expect(result.ruleResults.map((r) => r.rule)).toEqual([
      'AccountStatusRule',
      'OverdueInvoiceRule',
      'CreditLimitRule',
    ]);
  });

  it('counts approved but undelivered orders in the exposure', async () => {
    // limit 1000.00, balance 300.00, undelivered 200.00 -> available 500.00
    const result = await service().check(input(50_001, 20_000));
    expect(result.approved).toBe(false);
    expect(result.toSnapshot()).toMatchObject({
      limit: 100_000,
      exposure: 50_000,
      available: 50_000,
      orderTotal: 50_001,
      policyVersion: 2,
    });
    expect(result.rejectionReason).toContain('exceeds the available credit');
  });

  it('rejects a workshop with an invoice overdue longer than the policy allows', async () => {
    invoices.invoices = [overdueInvoice(30)];
    const result = await service().check(input(1_000));
    expect(result.approved).toBe(false);
    expect(result.rejectionReason).toContain('30 days overdue');
  });

  it('rejects a workshop that is on hold, while still reporting every rule', async () => {
    accounts.account = account(WorkshopStatus.ON_HOLD);
    const result = await service().check(input(1_000));
    expect(result.approved).toBe(false);
    expect(result.ruleResults).toHaveLength(3);
    expect(result.rejectionReason).toContain('ON_HOLD');
  });

  it('runs any rule it is given without knowing its class (Open/Closed)', async () => {
    const seen: CreditCheckContext[] = [];
    const customRule: CreditRule = {
      name: 'MaxOrderSizeRule',
      evaluate: (context) => {
        seen.push(context);
        return { rule: 'MaxOrderSizeRule', passed: false, message: 'Too big for one order.' };
      },
    };
    const result = await service([customRule]).check(input(1_000));
    expect(result.rejectionReason).toBe('Too big for one order.');
    expect(seen[0].creditLimit.toKurus()).toBe(100_000);
  });

  it('fails clearly when the workshop has no credit account', async () => {
    accounts.account = null;
    await expect(service().check(input(1))).rejects.toMatchObject({
      code: 'CREDIT_ACCOUNT_NOT_FOUND',
    });
    await expect(service().lockAccount('w1', tx)).rejects.toMatchObject({
      code: 'CREDIT_ACCOUNT_NOT_FOUND',
    });
  });

  it('fails clearly when no credit policy is in force', async () => {
    policies.policy = null;
    await expect(service().check(input(1))).rejects.toMatchObject({ code: 'NO_ACTIVE_POLICY' });
  });

  it('locks the credit account row of the workshop', async () => {
    await service().lockAccount('w1', tx);
    expect(accounts.locked).toEqual(['w1']);
  });

  it('previews limit, exposure and available credit for the workshop', async () => {
    const preview = await service().preview('w1', Money.fromKurus(20_000));
    expect(preview).toEqual({
      limit: 100_000,
      ledgerBalance: 30_000,
      approvedNotDelivered: 20_000,
      exposure: 50_000,
      available: 50_000,
    });
  });
});

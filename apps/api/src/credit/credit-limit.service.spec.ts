import { Role, WorkshopStatus } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import type { AuditLogRepository, AuditRecord } from '../shared/audit/audit-log.repository';
import type {
  TransactionClient,
  TransactionRunner,
} from '../shared/persistence/transaction-runner';
import { CreditLimitService } from './credit-limit.service';
import type {
  CreditAccountRepository,
  CreditAccountWithWorkshop,
} from './repositories/credit-account.repository';
import type {
  CreditLimitChangeWithUser,
  CreditLimitRepository,
  NewCreditLimitChange,
} from './repositories/credit-limit.repository';

const tx = { name: 'tx' } as unknown as TransactionClient;
const admin: AuthUser = {
  id: 'admin-1',
  email: 'admin@example.com',
  name: 'Admin',
  role: Role.SUPPLIER_ADMIN,
  workshopId: null,
};

describe('CreditLimitService', () => {
  let account: CreditAccountWithWorkshop;
  let locked: (TransactionClient | undefined)[];
  let changes: NewCreditLimitChange[];
  let audits: AuditRecord[];
  let service: CreditLimitService;

  beforeEach(() => {
    account = {
      id: 'acc-1',
      workshopId: 'w1',
      creditLimit: 5_000_000,
      paymentTermDays: 30,
      updatedAt: new Date(),
      workshop: { name: 'Garage', status: WorkshopStatus.ACTIVE },
    };
    locked = [];
    changes = [];
    audits = [];
    const accounts = {
      lockByWorkshopId: async (id: string, t: TransactionClient) => {
        locked.push(t);
        return id === 'w1' ? account : null;
      },
      findByWorkshopId: async (id: string) => (id === 'w1' ? account : null),
    } as unknown as CreditAccountRepository;
    const limits: CreditLimitRepository = {
      changeLimit: async (change) => {
        changes.push(change);
        account.creditLimit = change.newLimit;
        account.paymentTermDays = change.newPaymentTermDays;
        return { id: `chg-${changes.length}`, changedAt: new Date(), ...change };
      },
      findHistory: async () =>
        changes.map(
          (c, i) =>
            ({
              id: `chg-${i + 1}`,
              changedAt: new Date(),
              ...c,
              changedBy: { name: 'Admin' },
            }) as CreditLimitChangeWithUser,
        ),
    };
    const transactions: TransactionRunner = { run: (work) => work(tx) };
    const audit = { record: async (entry: AuditRecord) => void audits.push(entry) };
    service = new CreditLimitService(accounts, limits, transactions, audit as AuditLogRepository);
  });

  it('changes the limit under the account lock and keeps the old value in the history', async () => {
    const change = await service.changeLimit(admin, 'w1', {
      newLimit: 8_000_000,
      reason: 'Good payment record',
    });

    expect(locked).toEqual([tx]);
    expect(change).toMatchObject({
      workshopId: 'w1',
      oldLimit: 5_000_000,
      newLimit: 8_000_000,
      reason: 'Good payment record',
      changedById: 'admin-1',
      changedByName: 'Admin',
    });
    expect(account.creditLimit).toBe(8_000_000);
    expect(change).toMatchObject({ oldPaymentTermDays: 30, newPaymentTermDays: 30 });
    expect(audits[0]).toMatchObject({ actorId: 'admin-1', action: 'CREDIT_LIMIT_CHANGED' });
  });

  it('rejects a change that keeps both the limit and the payment term', async () => {
    await expect(
      service.changeLimit(admin, 'w1', {
        newLimit: 5_000_000,
        paymentTermDays: 30,
        reason: 'No change',
      }),
    ).rejects.toMatchObject({ code: 'TERMS_UNCHANGED' });
    expect(changes).toHaveLength(0);
  });

  it('changes only the payment term when the limit stays the same', async () => {
    const change = await service.changeLimit(admin, 'w1', {
      newLimit: 5_000_000,
      paymentTermDays: 45,
      reason: 'Longer term agreed',
    });
    expect(change).toMatchObject({
      oldLimit: 5_000_000,
      newLimit: 5_000_000,
      oldPaymentTermDays: 30,
      newPaymentTermDays: 45,
    });
    expect(account.paymentTermDays).toBe(45);
    expect(audits[0].data).toMatchObject({ oldPaymentTermDays: 30, newPaymentTermDays: 45 });
  });

  it('returns 404 for a workshop without a credit account', async () => {
    await expect(
      service.changeLimit(admin, 'missing', { newLimit: 1, reason: 'Test' }),
    ).rejects.toMatchObject({ code: 'CREDIT_ACCOUNT_NOT_FOUND', statusCode: 404 });
    await expect(service.history('missing')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('lists the limit history with the name of the user who changed it', async () => {
    await service.changeLimit(admin, 'w1', { newLimit: 6_000_000, reason: 'Raise' });
    const history = await service.history('w1');
    expect(history).toEqual([
      expect.objectContaining({ oldLimit: 5_000_000, newLimit: 6_000_000, changedByName: 'Admin' }),
    ]);
    expect(history[0]).not.toHaveProperty('changedBy');
  });
});

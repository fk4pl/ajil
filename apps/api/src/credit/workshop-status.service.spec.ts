import { Role, WorkshopStatus } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import type { AuditLogRepository, AuditRecord } from '../shared/audit/audit-log.repository';
import type {
  TransactionClient,
  TransactionRunner,
} from '../shared/persistence/transaction-runner';
import type {
  CreditAccountRepository,
  CreditAccountWithWorkshop,
} from './repositories/credit-account.repository';
import type { WorkshopStatusRepository } from './repositories/workshop-status.repository';
import { WorkshopStatusService } from './workshop-status.service';

const tx = { name: 'tx' } as unknown as TransactionClient;
const admin: AuthUser = {
  id: 'admin-1',
  email: 'admin@example.com',
  name: 'Admin',
  role: Role.SUPPLIER_ADMIN,
  workshopId: null,
};

describe('WorkshopStatusService', () => {
  let account: CreditAccountWithWorkshop;
  let locked: TransactionClient[];
  let audits: AuditRecord[];
  let service: WorkshopStatusService;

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
    audits = [];
    const accounts = {
      lockByWorkshopId: async (id: string, t: TransactionClient) => {
        locked.push(t);
        return id === 'w1' ? account : null;
      },
    } as unknown as CreditAccountRepository;
    const statuses: WorkshopStatusRepository = {
      setStatus: async (_id, status) => {
        account.workshop.status = status;
      },
    };
    const transactions: TransactionRunner = { run: (work) => work(tx) };
    const audit = { record: async (entry: AuditRecord) => void audits.push(entry) };
    service = new WorkshopStatusService(
      accounts,
      statuses,
      transactions,
      audit as AuditLogRepository,
    );
  });

  it('puts a workshop on hold under the account lock and audits the reason', async () => {
    const change = await service.changeStatus(admin, 'w1', {
      status: WorkshopStatus.ON_HOLD,
      reason: 'Cheque bounced',
    });

    expect(locked).toEqual([tx]);
    expect(account.workshop.status).toBe(WorkshopStatus.ON_HOLD);
    expect(change).toMatchObject({
      oldStatus: WorkshopStatus.ACTIVE,
      newStatus: WorkshopStatus.ON_HOLD,
      reason: 'Cheque bounced',
      changedByName: 'Admin',
    });
    expect(audits).toEqual([
      expect.objectContaining({
        actorId: 'admin-1',
        action: 'WORKSHOP_STATUS_CHANGED',
        entityId: 'w1',
        data: { oldStatus: 'ACTIVE', newStatus: 'ON_HOLD', reason: 'Cheque bounced' },
      }),
    ]);
  });

  it('refuses to set the status the workshop already has (422)', async () => {
    await expect(
      service.changeStatus(admin, 'w1', { status: WorkshopStatus.ACTIVE, reason: 'Again' }),
    ).rejects.toMatchObject({ code: 'STATUS_UNCHANGED', statusCode: 422 });
    expect(audits).toHaveLength(0);
  });

  it('returns 404 for a workshop without a credit account', async () => {
    await expect(
      service.changeStatus(admin, 'missing', { status: WorkshopStatus.BLOCKED, reason: 'Test' }),
    ).rejects.toMatchObject({ code: 'CREDIT_ACCOUNT_NOT_FOUND', statusCode: 404 });
  });
});

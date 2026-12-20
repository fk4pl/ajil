import { Role, type CreditPolicy } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import type { AuditLogRepository, AuditRecord } from '../shared/audit/audit-log.repository';
import type {
  TransactionClient,
  TransactionRunner,
} from '../shared/persistence/transaction-runner';
import { CreditPolicyService } from './credit-policy.service';
import type {
  CreditPolicyRepository,
  NewCreditPolicy,
} from './repositories/credit-policy.repository';

const now = new Date('2026-12-18T07:00:00Z');
const admin: AuthUser = {
  id: 'admin-1',
  email: 'admin@example.com',
  name: 'Admin',
  role: Role.SUPPLIER_ADMIN,
  workshopId: null,
};
const values = { defaultPaymentTermDays: 45, maxOverdueDaysBeforeHold: 10, dueSoonReminderDays: 5 };

/** Keeps the versions in memory and never changes a saved one, like the real table. */
const tx = { name: 'tx' } as unknown as TransactionClient;

class FakePolicies implements CreditPolicyRepository {
  rows: CreditPolicy[] = [
    {
      id: 'p1',
      version: 1,
      effectiveFrom: new Date('2026-06-01T00:00:00Z'),
      defaultPaymentTermDays: 30,
      maxOverdueDaysBeforeHold: 15,
      dueSoonReminderDays: 3,
      createdById: 'admin-1',
      createdAt: new Date('2026-06-01T00:00:00Z'),
    },
  ];

  async findActive(at: Date) {
    const inForce = this.rows.filter((p) => p.effectiveFrom <= at);
    return inForce.sort((a, b) => b.version - a.version)[0] ?? null;
  }
  async findAll() {
    return [...this.rows]
      .sort((a, b) => b.version - a.version)
      .map((p) => ({ ...p, createdBy: { name: 'Admin' } }));
  }
  async findLatest() {
    return [...this.rows].sort((a, b) => b.version - a.version)[0] ?? null;
  }
  async create(policy: NewCreditPolicy) {
    const row = { id: `p${policy.version}`, createdAt: now, ...policy };
    this.rows.push(row);
    return row;
  }
}

describe('CreditPolicyService', () => {
  let policies: FakePolicies;
  let audits: AuditRecord[];
  let service: CreditPolicyService;

  beforeEach(() => {
    policies = new FakePolicies();
    audits = [];
    const runInFakeTransaction: TransactionRunner = { run: (work) => work(tx) };
    service = new CreditPolicyService(
      policies,
      { record: async (entry: AuditRecord) => void audits.push(entry) } as AuditLogRepository,
      runInFakeTransaction,
    );
  });

  it('saves a change as a new version and keeps the old version unchanged', async () => {
    const before = { ...policies.rows[0] };
    const created = await service.createVersion(admin, values, now);

    expect(created).toMatchObject({ version: 2, ...values, active: true, createdByName: 'Admin' });
    expect(policies.rows[0]).toEqual(before);
    expect(audits[0]).toMatchObject({ action: 'CREDIT_POLICY_VERSION_CREATED' });
  });

  it('marks only the version in force as active', async () => {
    await service.createVersion(
      admin,
      { ...values, effectiveFrom: new Date('2027-01-01T00:00:00Z') },
      now,
    );
    const list = await service.list(now);
    expect(list.map((p) => [p.version, p.active])).toEqual([
      [2, false],
      [1, true],
    ]);
  });

  it('rejects a version that would start in the past', async () => {
    await expect(
      service.createVersion(admin, { ...values, effectiveFrom: new Date('2026-12-01') }, now),
    ).rejects.toMatchObject({ code: 'POLICY_RETROACTIVE' });
    expect(policies.rows).toHaveLength(1);
  });
});

import { Role, type CreditPolicy } from '@prisma/client';
import type { PasswordHasher } from '../auth/password/password-hasher';
import type { AuthUser } from '../common/auth/auth-user';
import type { CreditPolicyRepository } from '../credit/repositories/credit-policy.repository';
import type { AuditLogRepository, AuditRecord } from '../shared/audit/audit-log.repository';
import type {
  TransactionClient,
  TransactionRunner,
} from '../shared/persistence/transaction-runner';
import type {
  NewUser,
  NewWorkshopAccount,
  UserAdminRepository,
  UserSummary,
} from './repositories/user-admin.repository';
import { UserManagementService } from './user-management.service';

const tx = { name: 'tx' } as unknown as TransactionClient;
const admin: AuthUser = {
  id: 'admin-1',
  email: 'admin@ajil.local',
  name: 'Admin',
  role: Role.SUPPLIER_ADMIN,
  workshopId: null,
};
const policy = { version: 2, defaultPaymentTermDays: 45 } as CreditPolicy;

/** In-memory users and workshops; records which transaction each write used. */
class FakeUserAdmin implements UserAdminRepository {
  users: (NewUser & { id: string })[] = [
    {
      id: 'u-0',
      email: 'taken@ajil.local',
      name: 'Existing',
      passwordHash: 'x',
      role: Role.SUPPLIER_STAFF,
      workshopId: null,
    },
  ];
  workshops: (NewWorkshopAccount & { id: string })[] = [];
  writes: (TransactionClient | undefined)[] = [];

  async findAll() {
    return this.users.map((u) => this.summary(u));
  }
  async emailExists(email: string) {
    return this.users.some((u) => u.email === email);
  }
  async taxNumberExists(taxNumber: string) {
    return taxNumber === '1234567890' || this.workshops.some((w) => w.taxNumber === taxNumber);
  }
  async createWorkshopAccount(workshop: NewWorkshopAccount, t: TransactionClient) {
    this.writes.push(t);
    const id = `w-${this.workshops.length + 1}`;
    this.workshops.push({ ...workshop, id });
    return { id, name: workshop.name };
  }
  async createUser(user: NewUser, t?: TransactionClient) {
    this.writes.push(t);
    const created = { ...user, id: `u-${this.users.length}` };
    this.users.push(created);
    return this.summary(created);
  }
  private summary(u: NewUser & { id: string }): UserSummary {
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      workshopId: u.workshopId,
      workshopName: this.workshops.find((w) => w.id === u.workshopId)?.name ?? null,
      createdAt: new Date(),
    };
  }
}

const workshopInput = {
  workshopName: 'Ozturk Oto',
  taxNumber: '9876543210',
  phone: '+90 212 000 00 00',
  address: 'Istanbul',
  creditLimit: 2_000_000,
  email: 'ozturk@ajil.local',
  userName: 'Ali Ozturk',
  password: 'Workshop123!',
};

describe('UserManagementService', () => {
  let users: FakeUserAdmin;
  let audits: AuditRecord[];
  let activePolicy: CreditPolicy | null;
  let service: UserManagementService;

  beforeEach(() => {
    users = new FakeUserAdmin();
    audits = [];
    activePolicy = policy;
    const policies = { findActive: async () => activePolicy } as unknown as CreditPolicyRepository;
    const hasher: PasswordHasher = {
      hash: async (plain) => `hashed:${plain}`,
      verify: async () => false,
    };
    const transactions: TransactionRunner = { run: (work) => work(tx) };
    const audit = { record: async (entry: AuditRecord) => void audits.push(entry) };
    service = new UserManagementService(
      users,
      policies,
      hasher,
      transactions,
      audit as AuditLogRepository,
    );
  });

  describe('opening a workshop', () => {
    it('creates the workshop, its account and its login in one transaction', async () => {
      const created = await service.createWorkshop(admin, workshopInput);

      expect(users.writes).toEqual([tx, tx]);
      expect(created).toMatchObject({
        workshopName: 'Ozturk Oto',
        creditLimit: 2_000_000,
        user: { email: 'ozturk@ajil.local', role: Role.WORKSHOP, workshopName: 'Ozturk Oto' },
      });
      expect(users.users.at(-1)?.passwordHash).toBe('hashed:Workshop123!');
      expect(audits.map((a) => a.action)).toEqual(['WORKSHOP_CREATED', 'USER_CREATED']);
    });

    it('takes the payment term from the policy in force (its default for new accounts)', async () => {
      const created = await service.createWorkshop(admin, workshopInput);
      expect(created).toMatchObject({ paymentTermDays: 45, policyVersion: 2 });
      expect(users.workshops[0]).toMatchObject({ paymentTermDays: 45, createdById: 'admin-1' });
    });

    it('refuses a tax number that is already used (409) and creates nothing', async () => {
      await expect(
        service.createWorkshop(admin, { ...workshopInput, taxNumber: '1234567890' }),
      ).rejects.toMatchObject({ code: 'TAX_NUMBER_TAKEN', statusCode: 409 });
      expect(users.workshops).toHaveLength(0);
    });

    it('refuses an email that is already used (409) and creates nothing', async () => {
      await expect(
        service.createWorkshop(admin, { ...workshopInput, email: 'taken@ajil.local' }),
      ).rejects.toMatchObject({ code: 'EMAIL_TAKEN', statusCode: 409 });
      expect(users.workshops).toHaveLength(0);
    });

    it('refuses to open an account when no credit policy is in force', async () => {
      activePolicy = null;
      await expect(service.createWorkshop(admin, workshopInput)).rejects.toMatchObject({
        code: 'NO_ACTIVE_POLICY',
      });
    });
  });

  describe('adding a staff user', () => {
    it('creates a SUPPLIER_STAFF user with a hashed password and audits it', async () => {
      const staff = await service.createStaff(admin, {
        email: 'new.staff@ajil.local',
        name: 'New Staff',
        password: 'Staff123!',
      });
      expect(staff).toMatchObject({ role: Role.SUPPLIER_STAFF, workshopId: null });
      expect(users.users.at(-1)?.passwordHash).toBe('hashed:Staff123!');
      expect(audits[0]).toMatchObject({ action: 'USER_CREATED', actorId: 'admin-1' });
    });

    it('refuses an email that is already used (409)', async () => {
      await expect(
        service.createStaff(admin, {
          email: 'taken@ajil.local',
          name: 'Duplicate',
          password: 'Staff123!',
        }),
      ).rejects.toMatchObject({ code: 'EMAIL_TAKEN', statusCode: 409 });
    });
  });
});

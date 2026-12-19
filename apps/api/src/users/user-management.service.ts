import { Inject, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PASSWORD_HASHER, type PasswordHasher } from '../auth/password/password-hasher';
import type { AuthUser } from '../common/auth/auth-user';
import {
  CREDIT_POLICY_REPOSITORY,
  type CreditPolicyRepository,
} from '../credit/repositories/credit-policy.repository';
import {
  AUDIT_LOG_REPOSITORY,
  type AuditLogRepository,
} from '../shared/audit/audit-log.repository';
import { DomainError } from '../shared/domain/domain-error';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../shared/persistence/transaction-runner';
import { emailTaken, taxNumberTaken } from './domain/user-errors';
import type { CreateStaffDto, CreateWorkshopDto } from './dto/user.dto';
import {
  USER_ADMIN_REPOSITORY,
  type UserAdminRepository,
  type UserSummary,
} from './repositories/user-admin.repository';

export interface CreatedWorkshopView {
  workshopId: string;
  workshopName: string;
  creditLimit: number; // kuruş
  /** Taken from the credit policy in force (its default term for new accounts). */
  paymentTermDays: number;
  policyVersion: number;
  user: UserSummary;
}

/**
 * The supplier admin's user management: list users, add a staff user, and
 * open a new workshop (workshop, credit account and first login user) in one
 * transaction, so a workshop never exists without its account or its login.
 */
@Injectable()
export class UserManagementService {
  constructor(
    @Inject(USER_ADMIN_REPOSITORY) private readonly users: UserAdminRepository,
    @Inject(CREDIT_POLICY_REPOSITORY) private readonly policies: CreditPolicyRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(TRANSACTION_RUNNER) private readonly transactions: TransactionRunner,
    @Inject(AUDIT_LOG_REPOSITORY) private readonly audit: AuditLogRepository,
  ) {}

  list(): Promise<UserSummary[]> {
    return this.users.findAll();
  }

  async createStaff(admin: AuthUser, dto: CreateStaffDto): Promise<UserSummary> {
    // Hashing is slow on purpose (bcrypt), so it runs before the transaction starts.
    const passwordHash = await this.hasher.hash(dto.password);
    return this.transactions.run(async (tx) => {
      if (await this.users.emailExists(dto.email, tx)) throw emailTaken();
      const user = await this.users.createUser(
        {
          email: dto.email,
          name: dto.name,
          passwordHash,
          role: Role.SUPPLIER_STAFF,
          workshopId: null,
        },
        tx,
      );
      await this.audit.record(
        {
          actorId: admin.id,
          action: 'USER_CREATED',
          entityType: 'User',
          entityId: user.id,
          data: { email: user.email, role: user.role },
        },
        tx,
      );
      return user;
    });
  }

  async createWorkshop(
    admin: AuthUser,
    dto: CreateWorkshopDto,
    now: Date = new Date(),
  ): Promise<CreatedWorkshopView> {
    const passwordHash = await this.hasher.hash(dto.password);
    return this.transactions.run(async (tx) => {
      const policy = await this.policies.findActive(now, tx);
      if (!policy) {
        throw new DomainError('NO_ACTIVE_POLICY', 'There is no credit policy in force.');
      }
      if (await this.users.taxNumberExists(dto.taxNumber, tx)) throw taxNumberTaken();
      if (await this.users.emailExists(dto.email, tx)) throw emailTaken();

      const workshop = await this.users.createWorkshopAccount(
        {
          name: dto.workshopName,
          taxNumber: dto.taxNumber,
          phone: dto.phone,
          address: dto.address,
          creditLimit: dto.creditLimit,
          paymentTermDays: policy.defaultPaymentTermDays,
          createdById: admin.id,
        },
        tx,
      );
      const user = await this.users.createUser(
        {
          email: dto.email,
          name: dto.userName,
          passwordHash,
          role: Role.WORKSHOP,
          workshopId: workshop.id,
        },
        tx,
      );

      await this.audit.record(
        {
          actorId: admin.id,
          action: 'WORKSHOP_CREATED',
          entityType: 'Workshop',
          entityId: workshop.id,
          data: {
            name: workshop.name,
            taxNumber: dto.taxNumber,
            creditLimit: dto.creditLimit,
            paymentTermDays: policy.defaultPaymentTermDays,
            policyVersion: policy.version,
          },
        },
        tx,
      );
      await this.audit.record(
        {
          actorId: admin.id,
          action: 'USER_CREATED',
          entityType: 'User',
          entityId: user.id,
          data: { email: user.email, role: user.role, workshopId: workshop.id },
        },
        tx,
      );

      return {
        workshopId: workshop.id,
        workshopName: workshop.name,
        creditLimit: dto.creditLimit,
        paymentTermDays: policy.defaultPaymentTermDays,
        policyVersion: policy.version,
        user,
      };
    });
  }
}

import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../common/auth/auth-user';
import {
  AUDIT_LOG_REPOSITORY,
  type AuditLogRepository,
} from '../shared/audit/audit-log.repository';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../shared/persistence/transaction-runner';
import { nextPolicyVersion } from './domain/policy-version';
import type { CreatePolicyVersionDto } from './dto/credit.dto';
import {
  CREDIT_POLICY_REPOSITORY,
  type CreditPolicyRepository,
} from './repositories/credit-policy.repository';

export interface CreditPolicyView {
  id: string;
  version: number;
  effectiveFrom: Date;
  defaultPaymentTermDays: number;
  maxOverdueDaysBeforeHold: number;
  dueSoonReminderDays: number;
  createdByName: string;
  createdAt: Date;
  /** The version the credit check and the reminders use right now. */
  active: boolean;
}

/** Listing policy versions and adding a new one. Old versions are never changed. */
@Injectable()
export class CreditPolicyService {
  constructor(
    @Inject(CREDIT_POLICY_REPOSITORY) private readonly policies: CreditPolicyRepository,
    @Inject(AUDIT_LOG_REPOSITORY) private readonly audit: AuditLogRepository,
    @Inject(TRANSACTION_RUNNER) private readonly transactions: TransactionRunner,
  ) {}

  async list(now: Date = new Date()): Promise<CreditPolicyView[]> {
    const active = await this.policies.findActive(now);
    return (await this.policies.findAll()).map((p) => ({
      id: p.id,
      version: p.version,
      effectiveFrom: p.effectiveFrom,
      defaultPaymentTermDays: p.defaultPaymentTermDays,
      maxOverdueDaysBeforeHold: p.maxOverdueDaysBeforeHold,
      dueSoonReminderDays: p.dueSoonReminderDays,
      createdByName: p.createdBy.name,
      createdAt: p.createdAt,
      active: p.id === active?.id,
    }));
  }

  async createVersion(
    user: AuthUser,
    dto: CreatePolicyVersionDto,
    now: Date = new Date(),
  ): Promise<CreditPolicyView> {
    // The version and its audit record are saved together. If two admins save at
    // the same moment, both pick the same number; the unique index on `version`
    // stops the second one with 409 CONCURRENT_UPDATE (see the repository).
    const policy = await this.transactions.run(async (tx) => {
      const { version, effectiveFrom } = nextPolicyVersion(
        await this.policies.findLatest(tx),
        dto.effectiveFrom,
        now,
      );
      const created = await this.policies.create(
        {
          version,
          effectiveFrom,
          defaultPaymentTermDays: dto.defaultPaymentTermDays,
          maxOverdueDaysBeforeHold: dto.maxOverdueDaysBeforeHold,
          dueSoonReminderDays: dto.dueSoonReminderDays,
          createdById: user.id,
        },
        tx,
      );
      await this.audit.record(
        {
          actorId: user.id,
          action: 'CREDIT_POLICY_VERSION_CREATED',
          entityType: 'CreditPolicy',
          entityId: created.id,
          data: { version, effectiveFrom: effectiveFrom.toISOString() },
        },
        tx,
      );
      return created;
    });
    return {
      ...policy,
      createdByName: user.name,
      active: policy.effectiveFrom.getTime() <= now.getTime(),
    };
  }
}

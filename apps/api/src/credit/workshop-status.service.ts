import { Inject, Injectable } from '@nestjs/common';
import type { WorkshopStatus } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import {
  AUDIT_LOG_REPOSITORY,
  type AuditLogRepository,
} from '../shared/audit/audit-log.repository';
import { DomainError } from '../shared/domain/domain-error';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../shared/persistence/transaction-runner';
import type { ChangeWorkshopStatusDto } from './dto/credit.dto';
import {
  CREDIT_ACCOUNT_REPOSITORY,
  type CreditAccountRepository,
} from './repositories/credit-account.repository';
import {
  WORKSHOP_STATUS_REPOSITORY,
  type WorkshopStatusRepository,
} from './repositories/workshop-status.repository';

export interface WorkshopStatusChangeView {
  workshopId: string;
  oldStatus: WorkshopStatus;
  newStatus: WorkshopStatus;
  reason: string;
  changedByName: string;
  changedAt: Date;
}

/**
 * Putting a workshop on hold, blocking it or making it active again. Only an
 * ACTIVE workshop passes AccountStatusRule, so this decides whether its next
 * orders can be approved. Orders already approved and existing invoices are
 * not touched. The reason and the user are kept in the audit log.
 */
@Injectable()
export class WorkshopStatusService {
  constructor(
    @Inject(CREDIT_ACCOUNT_REPOSITORY) private readonly accounts: CreditAccountRepository,
    @Inject(WORKSHOP_STATUS_REPOSITORY) private readonly statuses: WorkshopStatusRepository,
    @Inject(TRANSACTION_RUNNER) private readonly transactions: TransactionRunner,
    @Inject(AUDIT_LOG_REPOSITORY) private readonly audit: AuditLogRepository,
  ) {}

  changeStatus(
    user: AuthUser,
    workshopId: string,
    dto: ChangeWorkshopStatusDto,
    now: Date = new Date(),
  ): Promise<WorkshopStatusChangeView> {
    return this.transactions.run(async (tx) => {
      // Same row lock as an order approval: an approval running at the same
      // moment sees either the old status or the new one.
      const account = await this.accounts.lockByWorkshopId(workshopId, tx);
      if (!account) {
        throw new DomainError(
          'CREDIT_ACCOUNT_NOT_FOUND',
          'The workshop has no credit account.',
          404,
        );
      }
      const oldStatus = account.workshop.status;
      if (oldStatus === dto.status) {
        throw new DomainError('STATUS_UNCHANGED', `The workshop is already ${oldStatus}.`);
      }

      await this.statuses.setStatus(workshopId, dto.status, tx);
      await this.audit.record(
        {
          actorId: user.id,
          action: 'WORKSHOP_STATUS_CHANGED',
          entityType: 'Workshop',
          entityId: workshopId,
          data: { oldStatus, newStatus: dto.status, reason: dto.reason },
        },
        tx,
      );
      return {
        workshopId,
        oldStatus,
        newStatus: dto.status,
        reason: dto.reason,
        changedByName: user.name,
        changedAt: now,
      };
    });
  }
}

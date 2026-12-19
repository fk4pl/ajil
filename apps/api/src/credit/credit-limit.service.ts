import { Inject, Injectable } from '@nestjs/common';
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
import type { ChangeCreditLimitDto } from './dto/credit.dto';
import {
  CREDIT_ACCOUNT_REPOSITORY,
  type CreditAccountRepository,
} from './repositories/credit-account.repository';
import {
  CREDIT_LIMIT_REPOSITORY,
  type CreditLimitRepository,
} from './repositories/credit-limit.repository';

export interface CreditLimitChangeView {
  id: string;
  workshopId: string;
  oldLimit: number;
  newLimit: number;
  oldPaymentTermDays: number;
  newPaymentTermDays: number;
  reason: string;
  changedById: string;
  changedByName: string;
  changedAt: Date;
}

/**
 * Changing a workshop's credit terms: the limit and, optionally, the payment
 * term. The change is saved as a history row (who, when, old and new values,
 * why); existing invoices and their due dates are not touched, so a new limit
 * only affects later credit checks and a new term only later invoices.
 */
@Injectable()
export class CreditLimitService {
  constructor(
    @Inject(CREDIT_ACCOUNT_REPOSITORY) private readonly accounts: CreditAccountRepository,
    @Inject(CREDIT_LIMIT_REPOSITORY) private readonly limits: CreditLimitRepository,
    @Inject(TRANSACTION_RUNNER) private readonly transactions: TransactionRunner,
    @Inject(AUDIT_LOG_REPOSITORY) private readonly audit: AuditLogRepository,
  ) {}

  changeLimit(
    user: AuthUser,
    workshopId: string,
    dto: ChangeCreditLimitDto,
  ): Promise<CreditLimitChangeView> {
    return this.transactions.run(async (tx) => {
      // Same row lock as an order approval: an approval running at the same
      // moment sees either the old limit or the new one, never a mix.
      const account = await this.accounts.lockByWorkshopId(workshopId, tx);
      if (!account) throw noAccount();
      const newPaymentTermDays = dto.paymentTermDays ?? account.paymentTermDays;
      if (account.creditLimit === dto.newLimit && account.paymentTermDays === newPaymentTermDays) {
        throw new DomainError(
          'TERMS_UNCHANGED',
          'The new limit and payment term are the same as the current ones.',
        );
      }

      const change = await this.limits.changeLimit(
        {
          workshopId,
          oldLimit: account.creditLimit,
          newLimit: dto.newLimit,
          oldPaymentTermDays: account.paymentTermDays,
          newPaymentTermDays,
          reason: dto.reason,
          changedById: user.id,
        },
        tx,
      );
      await this.audit.record(
        {
          actorId: user.id,
          action: 'CREDIT_LIMIT_CHANGED',
          entityType: 'CreditAccount',
          entityId: account.id,
          data: {
            workshopId,
            oldLimit: change.oldLimit,
            newLimit: change.newLimit,
            oldPaymentTermDays: change.oldPaymentTermDays,
            newPaymentTermDays: change.newPaymentTermDays,
            reason: change.reason,
          },
        },
        tx,
      );
      return { ...change, changedByName: user.name };
    });
  }

  async history(workshopId: string): Promise<CreditLimitChangeView[]> {
    if (!(await this.accounts.findByWorkshopId(workshopId))) throw noAccount();
    return (await this.limits.findHistory(workshopId)).map(({ changedBy, ...change }) => ({
      ...change,
      changedByName: changedBy.name,
    }));
  }
}

function noAccount(): DomainError {
  return new DomainError('CREDIT_ACCOUNT_NOT_FOUND', 'The workshop has no credit account.', 404);
}

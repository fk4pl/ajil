import { Inject, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import { assertCanAccessWorkshop } from '../common/auth/workshop-access';
import { DomainError } from '../shared/domain/domain-error';
import { Money } from '../shared/domain/money';
import { Statement } from './domain/statement';
import {
  LEDGER_ENTRY_REPOSITORY,
  type LedgerEntryRepository,
} from './repositories/ledger-entry.repository';

/** The account statement as the API returns it. Amounts are integer kuruş. */
export interface StatementView {
  workshopId: string;
  rows: {
    entryId: string;
    date: Date;
    type: string;
    description: string;
    referenceId: string;
    debit: number;
    credit: number;
    balance: number;
  }[];
  totalDebit: number;
  totalCredit: number;
  /** Positive: the workshop owes the supplier. Negative: the workshop has credit (advance). */
  closingBalance: number;
}

/** Read side of the ledger. Entries are written by invoicing, payments and returns. */
@Injectable()
export class LedgerService {
  constructor(@Inject(LEDGER_ENTRY_REPOSITORY) private readonly ledger: LedgerEntryRepository) {}

  async statement(user: AuthUser, requestedWorkshopId?: string): Promise<StatementView> {
    const workshopId = this.workshopFor(user, requestedWorkshopId);
    const entries = await this.ledger.findByWorkshop(workshopId);
    const statement = new Statement(
      entries.map((entry) => ({ ...entry, amount: Money.fromKurus(entry.amount) })),
    );
    return {
      workshopId,
      rows: statement.rows.map((row) => ({
        ...row,
        debit: row.debit.toKurus(),
        credit: row.credit.toKurus(),
        balance: row.balance.toKurus(),
      })),
      totalDebit: statement.totalDebit.toKurus(),
      totalCredit: statement.totalCredit.toKurus(),
      closingBalance: statement.closingBalance.toKurus(),
    };
  }

  /** Workshop users get their own statement; supplier users must say which workshop. */
  private workshopFor(user: AuthUser, requested?: string): string {
    if (user.role === Role.WORKSHOP) {
      if (!user.workshopId) {
        throw new DomainError('NO_WORKSHOP', 'This user is not linked to a workshop.', 403);
      }
      if (requested) assertCanAccessWorkshop(user, requested); // 403 for another workshop
      return user.workshopId;
    }
    if (!requested) {
      throw new DomainError('WORKSHOP_REQUIRED', 'Choose a workshop to see its statement.', 400);
    }
    return requested;
  }
}

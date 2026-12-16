// Pattern: Repository, see docs/DESIGN.md
// Owner: Phase 1 (credit) / Phase 5 (limit history). Extend as needed.
import type { CreditAccount, CreditLimitChange } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const CREDIT_ACCOUNT_REPOSITORY = Symbol('CREDIT_ACCOUNT_REPOSITORY');

export interface CreditAccountRepository {
  findByWorkshopId(workshopId: string, tx?: TransactionClient): Promise<CreditAccount | null>;
  /**
   * Reads the account with SELECT ... FOR UPDATE, so that two approvals for the
   * same workshop run one after the other. Must be called inside a transaction.
   */
  lockByWorkshopId(workshopId: string, tx: TransactionClient): Promise<CreditAccount | null>;
  findLimitHistory(workshopId: string): Promise<CreditLimitChange[]>;
}

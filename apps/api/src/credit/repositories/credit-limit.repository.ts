// Pattern: Repository, see docs/DESIGN.md
import type { CreditLimitChange } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const CREDIT_LIMIT_REPOSITORY = Symbol('CREDIT_LIMIT_REPOSITORY');

export type CreditLimitChangeWithUser = CreditLimitChange & { changedBy: { name: string } };

export interface NewCreditLimitChange {
  workshopId: string;
  oldLimit: number; // kuruş
  newLimit: number; // kuruş
  oldPaymentTermDays: number;
  newPaymentTermDays: number;
  reason: string;
  changedById: string;
}

/**
 * Changing a credit account's terms (limit and payment term) and reading their history. Kept apart from
 * CreditAccountRepository, which the credit check uses, so neither user
 * depends on methods it does not need (Interface Segregation).
 */
export interface CreditLimitRepository {
  /**
   * Sets the new limit and payment term on the account and appends a CreditLimitChange row.
   * Call it inside the transaction that locked the account.
   */
  changeLimit(change: NewCreditLimitChange, tx: TransactionClient): Promise<CreditLimitChange>;
  /** Newest first. */
  findHistory(workshopId: string): Promise<CreditLimitChangeWithUser[]>;
}

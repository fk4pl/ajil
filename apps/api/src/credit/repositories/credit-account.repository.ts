// Pattern: Repository, see docs/DESIGN.md
// Limit and term changes and their history live in CreditLimitRepository.
import type { CreditAccount, WorkshopStatus } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const CREDIT_ACCOUNT_REPOSITORY = Symbol('CREDIT_ACCOUNT_REPOSITORY');

/** The account together with its workshop's status (needed by AccountStatusRule). */
export type CreditAccountWithWorkshop = CreditAccount & {
  workshop: { name: string; status: WorkshopStatus };
};

export interface CreditAccountRepository {
  findByWorkshopId(
    workshopId: string,
    tx?: TransactionClient,
  ): Promise<CreditAccountWithWorkshop | null>;
  /**
   * Reads the account with SELECT ... FOR UPDATE, so that two approvals for the
   * same workshop run one after the other. Must be called inside a transaction.
   */
  lockByWorkshopId(
    workshopId: string,
    tx: TransactionClient,
  ): Promise<CreditAccountWithWorkshop | null>;
  /** Every credit account, by workshop name (overview screens). */
  findAll(): Promise<CreditAccountWithWorkshop[]>;
}

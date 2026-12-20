// Pattern: Repository, see docs/DESIGN.md
import type { WorkshopStatus } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const WORKSHOP_STATUS_REPOSITORY = Symbol('WORKSHOP_STATUS_REPOSITORY');

/**
 * Changing a workshop's account status. A separate, one-method interface, so
 * the credit check's CreditAccountRepository stays read-only (Interface Segregation).
 */
export interface WorkshopStatusRepository {
  /** Call it inside the transaction that locked the workshop's credit account. */
  setStatus(workshopId: string, status: WorkshopStatus, tx: TransactionClient): Promise<void>;
}

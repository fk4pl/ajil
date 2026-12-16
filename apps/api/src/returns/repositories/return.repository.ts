// Pattern: Repository, see docs/DESIGN.md
// Owner: Phase 4 (returns). Extend this interface as the module needs.
import type { Return, ReturnLine } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const RETURN_REPOSITORY = Symbol('RETURN_REPOSITORY');

export type ReturnWithLines = Return & { lines: ReturnLine[] };

export interface ReturnRepository {
  findById(id: string, tx?: TransactionClient): Promise<ReturnWithLines | null>;
  findByWorkshop(workshopId: string): Promise<ReturnWithLines[]>;
  /** Quantity of an invoice line already returned (requests that are not rejected). */
  returnedQuantity(invoiceLineId: string, tx?: TransactionClient): Promise<number>;
}

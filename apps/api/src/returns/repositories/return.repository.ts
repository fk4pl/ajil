// Pattern: Repository, see docs/DESIGN.md
// Owner: Phase 4 (returns).
//
// Return credit allocations are never changed or deleted: unused credit that is
// applied later gets *new* rows (addCreditAllocations), like payment advances.
import type { Return, ReturnCreditAllocation, ReturnLine, ReturnStatus } from '@prisma/client';
import type { Money } from '../../shared/domain/money';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import type { ProductReturn } from '../domain/product-return';

export const RETURN_REPOSITORY = Symbol('RETURN_REPOSITORY');

/** A return with its lines and credit allocations (enough to derive its unused credit). */
export type ReturnWithCredit = Return & {
  lines: ReturnLine[];
  allocations: ReturnCreditAllocation[];
};

/** A return with the names needed for display. */
export type ReturnForDisplay = Return & {
  lines: (ReturnLine & { invoiceLine: { product: { sku: string; name: string } } })[];
  allocations: (ReturnCreditAllocation & { invoice: { number: string } })[];
  invoice: { number: string };
  workshop: { name: string };
};

export interface NewCreditAllocation {
  invoiceId: string;
  amount: Money;
}

export interface ReturnFilter {
  workshopId?: string;
  status?: ReturnStatus;
}

export interface ReturnRepository {
  findById(id: string, tx?: TransactionClient): Promise<ReturnForDisplay | null>;
  /** Newest first, for the return screens. */
  findMany(filter: ReturnFilter): Promise<ReturnForDisplay[]>;
  /** Received returns of one workshop, oldest receipt first (used to apply unused credit). */
  findReceivedByWorkshop(workshopId: string, tx?: TransactionClient): Promise<ReturnWithCredit[]>;
  /**
   * Quantity already returned per invoice line of one invoice, counting every
   * return that is not REJECTED (a pending request reserves its quantity).
   */
  returnedQuantities(invoiceId: string, tx?: TransactionClient): Promise<Map<string, number>>;
  create(ret: ProductReturn, tx?: TransactionClient): Promise<void>;
  /**
   * Stores the new status and who changed it. Saves only if the row still has
   * `previousStatus`; otherwise a CONCURRENT_UPDATE error (409) is thrown.
   */
  save(ret: ProductReturn, previousStatus: ReturnStatus, tx?: TransactionClient): Promise<void>;
  /** Appends credit allocations to a received return. */
  addCreditAllocations(
    returnId: string,
    allocations: readonly NewCreditAllocation[],
    tx?: TransactionClient,
  ): Promise<void>;
}

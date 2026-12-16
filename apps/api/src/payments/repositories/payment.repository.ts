// Pattern: Repository, see docs/DESIGN.md
// Owner: Phase 3 (payments).
//
// Payments and their allocations are never changed or deleted: an advance that
// is used later gets *new* allocation rows (addAllocations), so the history of
// when each part of the money was applied stays visible.
import type { Payment, PaymentAllocation, PaymentMethod } from '@prisma/client';
import type { Money } from '../../shared/domain/money';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const PAYMENT_REPOSITORY = Symbol('PAYMENT_REPOSITORY');

export type PaymentWithAllocations = Payment & { allocations: PaymentAllocation[] };

/** A payment with the names needed for display. */
export type PaymentForDisplay = Payment & {
  workshop: { name: string };
  allocations: (PaymentAllocation & { invoice: { number: string } })[];
};

export interface NewAllocation {
  invoiceId: string;
  amount: Money;
}

export interface NewPayment {
  workshopId: string;
  amount: Money;
  method: PaymentMethod;
  reference: string | null;
  receivedAt: Date;
  recordedById: string;
  allocations: readonly NewAllocation[];
}

export interface PaymentFilter {
  workshopId?: string;
}

export interface PaymentRepository {
  findById(id: string, tx?: TransactionClient): Promise<PaymentForDisplay | null>;
  /** Newest first, for the payment screens. */
  findMany(filter: PaymentFilter): Promise<PaymentForDisplay[]>;
  /** Payments of one workshop with their allocations, oldest received first (used for advances). */
  findByWorkshop(workshopId: string, tx?: TransactionClient): Promise<PaymentWithAllocations[]>;
  /** Saves the payment together with its allocations. */
  create(payment: NewPayment, tx?: TransactionClient): Promise<{ id: string }>;
  /** Appends allocations to an existing payment (an advance applied to a new invoice). */
  addAllocations(
    paymentId: string,
    allocations: readonly NewAllocation[],
    tx?: TransactionClient,
  ): Promise<void>;
}

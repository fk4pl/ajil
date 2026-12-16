// Pattern: Repository, see docs/DESIGN.md
// Owner: Phase 3 (payments). Extend this interface as the module needs.
import type { Payment, PaymentAllocation } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const PAYMENT_REPOSITORY = Symbol('PAYMENT_REPOSITORY');

export type PaymentWithAllocations = Payment & { allocations: PaymentAllocation[] };

export interface PaymentRepository {
  findById(id: string, tx?: TransactionClient): Promise<PaymentWithAllocations | null>;
  findByWorkshop(workshopId: string): Promise<PaymentWithAllocations[]>;
}

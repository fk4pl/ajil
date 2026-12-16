// Pattern: Repository, see docs/DESIGN.md
// Owner: Phase 2 (invoicing). Extend this interface as the module needs.
import type { Invoice, InvoiceLine, PaymentAllocation, Return, ReturnLine } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const INVOICE_REPOSITORY = Symbol('INVOICE_REPOSITORY');

/** Everything needed to derive an invoice's open amount and status. */
export type InvoiceWithDetails = Invoice & {
  lines: InvoiceLine[];
  allocations: PaymentAllocation[];
  returns: (Return & { lines: ReturnLine[] })[];
};

export interface InvoiceRepository {
  findById(id: string, tx?: TransactionClient): Promise<InvoiceWithDetails | null>;
  findByWorkshop(workshopId: string, tx?: TransactionClient): Promise<InvoiceWithDetails[]>;
}

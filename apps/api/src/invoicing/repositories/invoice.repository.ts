// Pattern: Repository, see docs/DESIGN.md
import type {
  Invoice,
  InvoiceLine,
  PaymentAllocation,
  ReturnCreditAllocation,
} from '@prisma/client';
import type { Money } from '../../shared/domain/money';
import { TransactionClient } from '../../shared/persistence/transaction-runner';

export const INVOICE_REPOSITORY = Symbol('INVOICE_REPOSITORY');

/** Everything needed to derive an invoice's open amount and status. */
export type InvoiceWithDetails = Invoice & {
  lines: InvoiceLine[];
  allocations: PaymentAllocation[];
  returnCredits: ReturnCreditAllocation[];
};

/** An invoice with the names needed for display (product and workshop names). */
export type InvoiceForDisplay = Omit<InvoiceWithDetails, 'lines'> & {
  lines: (InvoiceLine & { product: { sku: string; name: string } })[];
  workshop: { name: string };
};

/** Data of a new invoice, copied from the delivered order. */
export interface NewInvoice {
  number: string;
  orderId: string;
  workshopId: string;
  issueDate: Date;
  dueDate: Date;
  amount: Money;
  createdById: string;
  lines: readonly { productId: string; quantity: number; unitPrice: Money; lineTotal: Money }[];
}

export interface InvoiceFilter {
  workshopId?: string;
}

export interface InvoiceRepository {
  findById(id: string, tx?: TransactionClient): Promise<InvoiceForDisplay | null>;
  /** Invoices of one workshop, oldest due date first (used by the credit check and FIFO). */
  findByWorkshop(workshopId: string, tx?: TransactionClient): Promise<InvoiceWithDetails[]>;
  /** Newest first, for the invoice screens. */
  findMany(filter: InvoiceFilter): Promise<InvoiceForDisplay[]>;
  /** The highest invoice number issued so far, or null. */
  findLatestNumber(tx?: TransactionClient): Promise<string | null>;
  /** Saves the invoice with its lines. A duplicate number throws a 409 DomainError. */
  create(invoice: NewInvoice, tx?: TransactionClient): Promise<{ id: string }>;
}

import type { ReturnStatus } from '@prisma/client';
import { Money } from '../shared/domain/money';
import { unusedReturnCredit } from './domain/return-credit';
import type { ReturnForDisplay } from './repositories/return.repository';

/** What the API returns for a return. Amounts are integer kuruş. */
export interface ReturnView {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  workshopId: string;
  workshopName: string;
  status: ReturnStatus;
  reason: string;
  requestedById: string;
  createdAt: Date;
  decidedById: string | null;
  decidedAt: Date | null;
  rejectionReason: string | null;
  receivedById: string | null;
  receivedAt: Date | null;
  totalAmount: number;
  /** Credit already applied to invoices (own invoice first, then others). */
  appliedCredit: number;
  /** Received but not yet applied: workshop credit, used on the next invoices. */
  unusedCredit: number;
  lines: { invoiceLineId: string; sku: string; name: string; quantity: number; amount: number }[];
  allocations: { invoiceId: string; invoiceNumber: string; amount: number; createdAt: Date }[];
}

/** One line of an invoice with how much of it can still be returned. */
export interface ReturnableLineView {
  invoiceLineId: string;
  sku: string;
  name: string;
  unitPrice: number;
  invoiced: number;
  returned: number;
  returnable: number;
}

export function toReturnView(record: ReturnForDisplay): ReturnView {
  const total = Money.sum(record.lines.map((line) => Money.fromKurus(line.amount)));
  const applied = Money.sum(record.allocations.map((a) => Money.fromKurus(a.amount)));
  return {
    id: record.id,
    invoiceId: record.invoiceId,
    invoiceNumber: record.invoice.number,
    workshopId: record.workshopId,
    workshopName: record.workshop.name,
    status: record.status,
    reason: record.reason,
    requestedById: record.requestedById,
    createdAt: record.createdAt,
    decidedById: record.decidedById,
    decidedAt: record.decidedAt,
    rejectionReason: record.rejectionReason,
    receivedById: record.receivedById,
    receivedAt: record.receivedAt,
    totalAmount: total.toKurus(),
    appliedCredit: applied.toKurus(),
    unusedCredit: unusedReturnCredit(record).toKurus(),
    lines: record.lines.map((line) => ({
      invoiceLineId: line.invoiceLineId,
      sku: line.invoiceLine.product.sku,
      name: line.invoiceLine.product.name,
      quantity: line.quantity,
      amount: line.amount,
    })),
    allocations: record.allocations.map((a) => ({
      invoiceId: a.invoiceId,
      invoiceNumber: a.invoice.number,
      amount: a.amount,
      createdAt: a.createdAt,
    })),
  };
}

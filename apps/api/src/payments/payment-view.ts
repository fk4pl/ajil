import type { PaymentMethod } from '@prisma/client';
import { unallocatedAmount } from './domain/payment-balance';
import type { PaymentForDisplay } from './repositories/payment.repository';

/** What the API returns for a payment. Amounts are integer kuruş. */
export interface PaymentView {
  id: string;
  workshopId: string;
  workshopName: string;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  receivedAt: Date;
  recordedById: string;
  createdAt: Date;
  allocatedAmount: number;
  /** Not yet applied to an invoice: workshop credit (advance). */
  unallocatedAmount: number;
  allocations: {
    invoiceId: string;
    invoiceNumber: string;
    amount: number;
    createdAt: Date;
  }[];
}

export function toPaymentView(record: PaymentForDisplay): PaymentView {
  const unallocated = unallocatedAmount(record).toKurus();
  return {
    id: record.id,
    workshopId: record.workshopId,
    workshopName: record.workshop.name,
    amount: record.amount,
    method: record.method,
    reference: record.reference,
    receivedAt: record.receivedAt,
    recordedById: record.recordedById,
    createdAt: record.createdAt,
    allocatedAmount: record.amount - unallocated,
    unallocatedAmount: unallocated,
    allocations: record.allocations.map((allocation) => ({
      invoiceId: allocation.invoiceId,
      invoiceNumber: allocation.invoice.number,
      amount: allocation.amount,
      createdAt: allocation.createdAt,
    })),
  };
}

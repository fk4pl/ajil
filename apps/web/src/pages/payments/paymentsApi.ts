import { api } from '../../api/client';
import type { Invoice } from '../invoicing/invoicingApi';

export type PaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'CHEQUE' | 'CREDIT_CARD';

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
  { value: 'CASH', label: 'Cash' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'CREDIT_CARD', label: 'Credit card' },
];

/** Amounts are integer kuruş. */
export interface Payment {
  id: string;
  workshopId: string;
  workshopName: string;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  receivedAt: string;
  createdAt: string;
  allocatedAmount: number;
  /** Not applied to an invoice yet: workshop credit (advance). */
  unallocatedAmount: number;
  allocations: { invoiceId: string; invoiceNumber: string; amount: number; createdAt: string }[];
}

export interface PaymentInput {
  workshopId: string;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  /** ISO date-time; omitted = now. */
  receivedAt?: string;
}

export interface WorkshopOption {
  id: string;
  name: string;
}

export const paymentsApi = {
  workshops: () => api.get<WorkshopOption[]>('/payments/workshops'),
  list: (workshopId?: string) =>
    api.get<Payment[]>(`/payments${workshopId ? `?workshopId=${workshopId}` : ''}`),
  /** The server allocates the amount to the oldest open invoices first. */
  record: (input: PaymentInput) => api.post<Payment>('/payments', input),
  invoicesOf: (workshopId: string) => api.get<Invoice[]>(`/invoices?workshopId=${workshopId}`),
};

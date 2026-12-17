import { api } from '../../api/client';
import type { Order } from '../orders/ordersApi';

/** Derived on the server from payment and return credit allocations; never stored. */
export type InvoiceStatus = 'OPEN' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE';

/** Amounts are integer kuruş. */
export interface Invoice {
  id: string;
  number: string;
  orderId: string;
  workshopId: string;
  workshopName: string;
  issueDate: string;
  dueDate: string;
  amount: number;
  paidAmount: number;
  returnedAmount: number;
  openAmount: number;
  status: InvoiceStatus;
  overdueDays: number;
  lines: {
    id: string;
    productId: string;
    sku: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }[];
}

export interface DeliveryInput {
  note?: string;
  /** ISO date-time; omitted = now. */
  deliveredAt?: string;
}

export const invoicingApi = {
  list: (status?: InvoiceStatus) =>
    api.get<Invoice[]>(`/invoices${status ? `?status=${status}` : ''}`),
  get: (id: string) => api.get<Invoice>(`/invoices/${id}`),
  /** Recording a delivery creates the invoice and its ledger entry on the server. */
  deliver: (orderId: string, input: DeliveryInput) =>
    api.post<Order>(`/orders/${orderId}/deliver`, input),
};

import { api } from '../../api/client';

export type OrderStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'DELIVERED' | 'REJECTED' | 'CANCELLED';

export interface RuleResult {
  rule: string;
  passed: boolean;
  message: string;
}

/** Values at decision time (amounts in kuruş). */
export interface CreditCheckSnapshot {
  checkedAt?: string;
  policyVersion: number;
  limit: number;
  exposure: number;
  available: number;
  orderTotal: number;
  oldestOverdueDays?: number;
  maxOverdueDaysBeforeHold?: number;
  rules: { rule: string; passed: boolean; message?: string }[];
}

export interface Order {
  id: string;
  workshopId: string;
  workshopName: string;
  status: OrderStatus;
  totalAmount: number;
  createdAt: string;
  decidedAt: string | null;
  rejectionReason: string | null;
  cancelledAt: string | null;
  policyVersion: number | null;
  creditCheckSnapshot: CreditCheckSnapshot | null;
  lines: {
    productId: string;
    sku: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }[];
}

export interface CreditPreview {
  limit: number;
  ledgerBalance: number;
  approvedNotDelivered: number;
  exposure: number;
  available: number;
}

export const ordersApi = {
  list: (status?: OrderStatus) => api.get<Order[]>(`/orders${status ? `?status=${status}` : ''}`),
  place: (lines: { productId: string; quantity: number }[]) =>
    api.post<Order>('/orders', { lines }),
  cancel: (id: string) => api.post<Order>(`/orders/${id}/cancel`),
  approve: (id: string) => api.post<Order>(`/orders/${id}/approve`),
  reject: (id: string, reason: string) => api.post<Order>(`/orders/${id}/reject`, { reason }),
  creditCheck: (id: string) => api.get<CreditCheckSnapshot>(`/orders/${id}/credit-check`),
  creditPreview: () => api.get<CreditPreview>('/orders/credit-preview'),
};

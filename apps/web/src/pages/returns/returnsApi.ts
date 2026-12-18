import { api } from '../../api/client';

export type ReturnStatus = 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'RECEIVED';

/** Amounts are integer kuruş. */
export interface Return {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  workshopId: string;
  workshopName: string;
  status: ReturnStatus;
  reason: string;
  createdAt: string;
  decidedAt: string | null;
  rejectionReason: string | null;
  receivedAt: string | null;
  totalAmount: number;
  /** Credit already applied to invoices (own invoice first, then others). */
  appliedCredit: number;
  /** Received but not applied yet: used on the next invoices. */
  unusedCredit: number;
  lines: { invoiceLineId: string; sku: string; name: string; quantity: number; amount: number }[];
  allocations: { invoiceId: string; invoiceNumber: string; amount: number; createdAt: string }[];
}

export interface ReturnableLine {
  invoiceLineId: string;
  sku: string;
  name: string;
  unitPrice: number;
  invoiced: number;
  returned: number;
  returnable: number;
}

export interface ReturnRequestInput {
  invoiceId: string;
  reason: string;
  lines: { invoiceLineId: string; quantity: number }[];
}

export const returnsApi = {
  list: (status?: ReturnStatus) =>
    api.get<Return[]>(`/returns${status ? `?status=${status}` : ''}`),
  returnable: (invoiceId: string) =>
    api.get<ReturnableLine[]>(`/returns/invoices/${invoiceId}/returnable`),
  request: (input: ReturnRequestInput) => api.post<Return>('/returns', input),
  approve: (id: string) => api.post<Return>(`/returns/${id}/approve`),
  reject: (id: string, reason: string) => api.post<Return>(`/returns/${id}/reject`, { reason }),
  /** The parts arrived: the server credits the workshop. */
  receive: (id: string) => api.post<Return>(`/returns/${id}/receive`),
};

import { api } from '../../api/client';

export type NotificationType =
  | 'INVOICE_DUE_SOON'
  | 'INVOICE_OVERDUE'
  | 'ORDER_APPROVED'
  | 'ORDER_REJECTED'
  | 'INVOICE_ISSUED'
  | 'PAYMENT_RECORDED'
  | 'RETURN_UPDATED';

export interface Notification {
  id: string;
  type: NotificationType;
  message: string;
  relatedInvoiceId: string | null;
  readAt: string | null;
  createdAt: string;
}

export const notificationsApi = {
  /** The logged-in user's own notifications, newest first. */
  list: () => api.get<Notification[]>('/notifications'),
  markRead: (id: string) => api.patch<void>(`/notifications/${id}/read`),
};

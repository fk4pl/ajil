import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Notification, NotificationType, notificationsApi } from './notificationsApi';
import { formatDateTime } from '../../format/date';
import { countUnread } from './unread';

const LABELS: Record<NotificationType, { text: string; className: string }> = {
  INVOICE_DUE_SOON: { text: 'Due soon', className: 'bg-amber-100 text-amber-800' },
  INVOICE_OVERDUE: { text: 'Overdue', className: 'bg-red-100 text-red-800' },
  ORDER_APPROVED: { text: 'Order approved', className: 'bg-green-100 text-green-800' },
  ORDER_REJECTED: { text: 'Order rejected', className: 'bg-red-100 text-red-800' },
  INVOICE_ISSUED: { text: 'Invoice', className: 'bg-blue-100 text-blue-800' },
  PAYMENT_RECORDED: { text: 'Payment', className: 'bg-green-100 text-green-800' },
  RETURN_UPDATED: { text: 'Return', className: 'bg-slate-200 text-slate-800' },
};

/**
 * Workshop screen: reminders for invoices due soon or overdue (created by the
 * daily job) and updates about orders, invoices, payments and returns.
 */
export function NotificationsPage() {
  const notifications = useQuery({ queryKey: ['notifications'], queryFn: notificationsApi.list });
  const unread = notifications.data ? countUnread(notifications.data) : 0;

  return (
    <section className="max-w-4xl space-y-4">
      <h1 className="text-2xl font-semibold">
        Notifications
        {unread > 0 && (
          <span className="ml-3 rounded-full bg-red-600 px-2 py-0.5 align-middle text-sm text-white">
            {unread} unread
          </span>
        )}
      </h1>
      {notifications.isError && <p className="text-red-600">{notifications.error.message}</p>}
      {notifications.data?.length === 0 && <p className="text-slate-500">No notifications.</p>}
      <ul className="space-y-2">
        {notifications.data?.map((n) => (
          <NotificationItem key={n.id} notification={n} />
        ))}
      </ul>
    </section>
  );
}

function NotificationItem({ notification: n }: { notification: Notification }) {
  const queryClient = useQueryClient();
  const markRead = useMutation({
    mutationFn: () => notificationsApi.markRead(n.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const label = LABELS[n.type];
  const unread = n.readAt === null;

  return (
    <li
      className={`flex items-start gap-3 rounded border p-3 text-sm ${
        unread ? 'border-slate-300 bg-white' : 'border-slate-200 bg-slate-50 text-slate-500'
      }`}
    >
      <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-medium ${label.className}`}>
        {label.text}
      </span>
      <div className="flex-1">
        <p className={unread ? 'font-medium' : ''}>{n.message}</p>
        <p className="text-xs text-slate-400">{formatDateTime(n.createdAt)}</p>
      </div>
      {unread && (
        <button
          onClick={() => markRead.mutate()}
          disabled={markRead.isPending}
          className="shrink-0 rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-100 disabled:opacity-50"
        >
          Mark as read
        </button>
      )}
    </li>
  );
}

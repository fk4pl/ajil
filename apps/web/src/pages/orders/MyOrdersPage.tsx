import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatMoney } from '../../api/money';
import { OrderLines, StatusBadge } from './OrderParts';
import { Order, ordersApi } from './ordersApi';
import { formatDateTime } from '../../format/date';

/** Workshop screen: own orders with their status; pending orders can be cancelled. */
export function MyOrdersPage() {
  const orders = useQuery({ queryKey: ['orders', 'mine'], queryFn: () => ordersApi.list() });

  return (
    <section className="max-w-4xl">
      <h1 className="mb-4 text-2xl font-semibold">My orders</h1>
      {orders.isLoading && <p className="text-slate-500">Loading…</p>}
      {orders.isError && <p className="text-red-600">{orders.error.message}</p>}
      {orders.data?.length === 0 && <p className="text-slate-500">You have no orders yet.</p>}
      <div className="space-y-3">
        {orders.data?.map((order) => (
          <OrderCard key={order.id} order={order} />
        ))}
      </div>
    </section>
  );
}

function OrderCard({ order }: { order: Order }) {
  const queryClient = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => ordersApi.cancel(order.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['credit-preview'] });
    },
  });

  return (
    <article className="rounded border border-slate-200 bg-white p-4">
      <header className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <StatusBadge status={order.status} />
          <span className="text-sm text-slate-500">{formatDateTime(order.createdAt)}</span>
        </div>
        <span className="font-semibold">{formatMoney(order.totalAmount)}</span>
      </header>
      <OrderLines order={order} />
      {order.rejectionReason && (
        <p className="mt-2 text-sm text-red-700">Rejected: {order.rejectionReason}</p>
      )}
      {order.status === 'PENDING_APPROVAL' && (
        <div className="mt-3 text-right">
          {cancel.isError && (
            <span className="mr-2 text-sm text-red-600">{cancel.error.message}</span>
          )}
          <button
            onClick={() => confirm('Cancel this order?') && cancel.mutate()}
            disabled={cancel.isPending}
            className="rounded border border-red-300 px-3 py-1 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            Cancel order
          </button>
        </div>
      )}
    </article>
  );
}

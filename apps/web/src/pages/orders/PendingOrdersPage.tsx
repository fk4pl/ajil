import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatMoney } from '../../api/money';
import { CreditCheckDetails, OrderLines, StatusBadge } from './OrderParts';
import { Order, OrderStatus, ordersApi } from './ordersApi';
import { formatDateTime } from '../../format/date';

const FILTERS: { label: string; status?: OrderStatus }[] = [
  { label: 'Pending', status: 'PENDING_APPROVAL' },
  { label: 'Approved', status: 'APPROVED' },
  { label: 'Rejected', status: 'REJECTED' },
  { label: 'All' },
];

/** An order decided on this screen, kept visible with its result after the list refreshes. */
interface Decided {
  order: Order;
  manual: boolean; // rejected with the Reject button, not by the credit check
}

/** Supplier screen: approve or reject orders, with rule-by-rule credit check details. */
export function PendingOrdersPage() {
  const [filter, setFilter] = useState(FILTERS[0]);
  // After Approve or Reject the order leaves the "Pending" list; keep its card on screen
  // with the outcome, so staff can see at once whether the credit check passed.
  const [decided, setDecided] = useState<Decided[]>([]);
  const orders = useQuery({
    queryKey: ['orders', 'supplier', filter.status ?? 'ALL'],
    queryFn: () => ordersApi.list(filter.status),
  });
  const decidedIds = new Set(decided.map((d) => d.order.id));
  const onDecided = (result: Decided) =>
    setDecided((list) => [result, ...list.filter((d) => d.order.id !== result.order.id)]);

  return (
    <section className="max-w-5xl">
      <h1 className="mb-4 text-2xl font-semibold">Orders</h1>
      <div className="mb-4 flex gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.label}
            onClick={() => setFilter(f)}
            className={`rounded px-3 py-1 text-sm ${f === filter ? 'bg-slate-900 text-white' : 'border border-slate-300 hover:bg-slate-100'}`}
          >
            {f.label}
          </button>
        ))}
      </div>
      {orders.isLoading && <p className="text-slate-500">Loading…</p>}
      {orders.isError && <p className="text-red-600">{orders.error.message}</p>}
      {decided.length > 0 && (
        <div className="mb-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Just decided</h2>
            <button
              onClick={() => setDecided([])}
              className="text-sm text-slate-500 hover:underline"
            >
              Clear
            </button>
          </div>
          {decided.map((d) => (
            <SupplierOrderCard key={d.order.id} order={d.order} outcome={d} />
          ))}
        </div>
      )}
      {orders.data?.length === 0 && <p className="text-slate-500">No orders.</p>}
      <div className="space-y-3">
        {orders.data
          ?.filter((order) => !decidedIds.has(order.id))
          .map((order) => (
            <SupplierOrderCard key={order.id} order={order} onDecided={onDecided} />
          ))}
      </div>
    </section>
  );
}

function SupplierOrderCard({
  order,
  outcome,
  onDecided,
}: {
  order: Order;
  outcome?: Decided;
  onDecided?: (result: Decided) => void;
}) {
  const queryClient = useQueryClient();
  const isPending = order.status === 'PENDING_APPROVAL';
  // A just-decided card opens with the stored credit check (limit, rules, policy version).
  const [showCheck, setShowCheck] = useState(outcome !== undefined);

  // Live check for pending orders; decided orders show the stored snapshot instead.
  const liveCheck = useQuery({
    queryKey: ['credit-check', order.id],
    queryFn: () => ordersApi.creditCheck(order.id),
    enabled: isPending && showCheck,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['orders'] });
  const approve = useMutation({
    mutationFn: () => ordersApi.approve(order.id),
    onSuccess: (decidedOrder) => {
      onDecided?.({ order: decidedOrder, manual: false });
      return refresh();
    },
  });
  const reject = useMutation({
    mutationFn: (reason: string) => ordersApi.reject(order.id, reason),
    onSuccess: (decidedOrder) => {
      onDecided?.({ order: decidedOrder, manual: true });
      return refresh();
    },
  });
  const error = approve.error ?? reject.error;

  function handleReject() {
    const reason = prompt('Reason for rejecting this order:');
    if (reason && reason.trim().length >= 3) reject.mutate(reason.trim());
  }

  const snapshot = isPending ? liveCheck.data : order.creditCheckSnapshot;

  return (
    <article className="rounded border border-slate-200 bg-white p-4">
      <header className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <StatusBadge status={order.status} />
          <span className="font-medium">{order.workshopName}</span>
          <span className="text-sm text-slate-500">{formatDateTime(order.createdAt)}</span>
        </div>
        <span className="font-semibold">{formatMoney(order.totalAmount)}</span>
      </header>
      {outcome && <OutcomeBanner outcome={outcome} />}
      <OrderLines order={order} />
      {!outcome && order.rejectionReason && (
        <p className="mt-2 text-sm text-red-700">Rejection reason: {order.rejectionReason}</p>
      )}

      <div className="mt-3 flex items-center gap-2">
        <button
          onClick={() => setShowCheck((v) => !v)}
          className="rounded border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100"
        >
          {showCheck ? 'Hide credit check' : 'Show credit check'}
        </button>
        {isPending && (
          <>
            <button
              onClick={() => approve.mutate()}
              disabled={approve.isPending || reject.isPending}
              className="rounded bg-green-700 px-3 py-1 text-sm text-white hover:bg-green-600 disabled:opacity-50"
            >
              Approve
            </button>
            <button
              onClick={handleReject}
              disabled={approve.isPending || reject.isPending}
              className="rounded bg-red-700 px-3 py-1 text-sm text-white hover:bg-red-600 disabled:opacity-50"
            >
              Reject…
            </button>
          </>
        )}
        {error && <span className="text-sm text-red-600">{error.message}</span>}
      </div>

      {showCheck && (
        <div className="mt-3">
          {isPending && liveCheck.isLoading && <p className="text-sm text-slate-500">Checking…</p>}
          {liveCheck.isError && <p className="text-sm text-red-600">{liveCheck.error.message}</p>}
          {snapshot && <CreditCheckDetails snapshot={snapshot} />}
          {!isPending && !snapshot && (
            <p className="text-sm text-slate-500">No credit check was stored for this order.</p>
          )}
        </div>
      )}
    </article>
  );
}

/** The result of the decision just made: approved, rejected by the credit check, or by staff. */
function OutcomeBanner({ outcome }: { outcome: Decided }) {
  const { order, manual } = outcome;
  if (order.status === 'APPROVED') {
    return (
      <p className="mb-2 rounded bg-green-50 px-3 py-2 text-sm text-green-800">
        Approved: every credit rule passed.
      </p>
    );
  }
  return (
    <p className="mb-2 rounded bg-red-50 px-3 py-2 text-sm text-red-800">
      {manual ? 'Rejected by you' : 'Rejected automatically by the credit check'}:{' '}
      {order.rejectionReason}
    </p>
  );
}

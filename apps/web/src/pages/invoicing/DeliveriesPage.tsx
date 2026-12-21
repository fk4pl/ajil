import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatMoney } from '../../api/money';
import { OrderLines } from '../orders/OrderParts';
import { Order, ordersApi } from '../orders/ordersApi';
import { InvoiceTable } from './InvoiceParts';
import { invoicingApi } from './invoicingApi';
import { formatDateTime } from '../../format/date';

/**
 * Supplier screen: approved orders waiting for delivery. Recording the
 * delivery creates the invoice and its ledger entry on the server.
 */
export function DeliveriesPage() {
  const approved = useQuery({
    queryKey: ['orders', 'supplier', 'APPROVED'],
    queryFn: () => ordersApi.list('APPROVED'),
  });
  const invoices = useQuery({ queryKey: ['invoices', 'all'], queryFn: () => invoicingApi.list() });

  return (
    <section className="max-w-5xl space-y-8">
      <div>
        <h1 className="mb-4 text-2xl font-semibold">Deliveries</h1>
        {approved.isLoading && <p className="text-slate-500">Loading…</p>}
        {approved.isError && <p className="text-red-600">{approved.error.message}</p>}
        {approved.data?.length === 0 && (
          <p className="text-slate-500">No approved orders are waiting for delivery.</p>
        )}
        <div className="space-y-3">
          {approved.data?.map((order) => (
            <DeliveryCard key={order.id} order={order} />
          ))}
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-xl font-semibold">Invoices</h2>
        {invoices.isError && <p className="text-red-600">{invoices.error.message}</p>}
        {invoices.data && (
          <InvoiceTable invoices={invoices.data} showWorkshop detailPath="/supplier/invoices" />
        )}
      </div>
    </section>
  );
}

function DeliveryCard({ order }: { order: Order }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const [deliveredAt, setDeliveredAt] = useState('');
  const deliver = useMutation({
    mutationFn: () =>
      invoicingApi.deliver(order.id, {
        note: note.trim() || undefined,
        deliveredAt: deliveredAt ? new Date(deliveredAt).toISOString() : undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
    },
  });

  return (
    <article className="rounded border border-slate-200 bg-white p-4">
      <header className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-medium">{order.workshopName}</span>
          <span className="text-sm text-slate-500">
            Approved {order.decidedAt ? formatDateTime(order.decidedAt) : ''}
          </span>
        </div>
        <span className="font-semibold">{formatMoney(order.totalAmount)}</span>
      </header>
      <OrderLines order={order} />
      <div className="mt-3 flex flex-wrap items-end gap-2 text-sm">
        <label className="flex flex-col">
          <span className="text-xs text-slate-500">Delivered at (empty = now)</span>
          <input
            type="datetime-local"
            value={deliveredAt}
            onChange={(e) => setDeliveredAt(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1"
          />
        </label>
        <label className="flex flex-1 flex-col">
          <span className="text-xs text-slate-500">Note (optional)</span>
          <input
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1"
          />
        </label>
        <button
          onClick={() => deliver.mutate()}
          disabled={deliver.isPending}
          className="rounded bg-green-700 px-3 py-1.5 text-white hover:bg-green-600 disabled:opacity-50"
        >
          Record delivery
        </button>
      </div>
      {deliver.isError && <p className="mt-2 text-sm text-red-600">{deliver.error.message}</p>}
    </article>
  );
}

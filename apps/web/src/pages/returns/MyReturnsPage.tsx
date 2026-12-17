import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatMoney } from '../../api/money';
import { invoicingApi } from '../invoicing/invoicingApi';
import { ReturnTable } from './ReturnParts';
import { returnsApi } from './returnsApi';

/**
 * Workshop screen: request a return of parts from one of the workshop's own
 * invoices, and follow its requests. The server checks that no more than the
 * invoiced quantity (minus earlier returns) is returned.
 */
export function MyReturnsPage() {
  const [invoiceId, setInvoiceId] = useState('');
  const invoices = useQuery({ queryKey: ['invoices', 'mine'], queryFn: () => invoicingApi.list() });
  const returns = useQuery({ queryKey: ['returns', 'mine'], queryFn: () => returnsApi.list() });

  return (
    <section className="max-w-5xl space-y-8">
      <div>
        <h1 className="mb-4 text-2xl font-semibold">Returns</h1>
        <label className="flex max-w-sm flex-col text-sm">
          <span className="text-xs text-slate-500">Return parts from invoice</span>
          <select
            value={invoiceId}
            onChange={(e) => setInvoiceId(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1"
          >
            <option value="">Choose an invoice</option>
            {invoices.data?.map((invoice) => (
              <option key={invoice.id} value={invoice.id}>
                {invoice.number} · {formatMoney(invoice.amount)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {invoiceId && (
        <ReturnRequestForm key={invoiceId} invoiceId={invoiceId} onDone={() => setInvoiceId('')} />
      )}

      <div>
        <h2 className="mb-3 text-xl font-semibold">My return requests</h2>
        {returns.isError && <p className="text-red-600">{returns.error.message}</p>}
        {returns.data?.length === 0 && <p className="text-slate-500">No returns yet.</p>}
        {returns.data && returns.data.length > 0 && <ReturnTable returns={returns.data} />}
      </div>
    </section>
  );
}

function ReturnRequestForm({ invoiceId, onDone }: { invoiceId: string; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [reason, setReason] = useState('');
  const lines = useQuery({
    queryKey: ['returns', 'returnable', invoiceId],
    queryFn: () => returnsApi.returnable(invoiceId),
  });

  const chosen = Object.entries(quantities)
    .filter(([, quantity]) => quantity > 0)
    .map(([invoiceLineId, quantity]) => ({ invoiceLineId, quantity }));
  const total = chosen.reduce((sum, item) => {
    const line = lines.data?.find((l) => l.invoiceLineId === item.invoiceLineId);
    return sum + (line ? line.unitPrice * item.quantity : 0);
  }, 0);

  const submit = useMutation({
    mutationFn: () => returnsApi.request({ invoiceId, reason: reason.trim(), lines: chosen }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['returns'] });
      onDone();
    },
  });

  return (
    <div className="rounded border border-slate-200 bg-white p-4 text-sm">
      <h2 className="mb-3 text-lg font-semibold">Request a return</h2>
      {lines.isError && <p className="text-red-600">{lines.error.message}</p>}
      {lines.data && (
        <table className="mb-3 w-full">
          <thead className="border-b text-left text-slate-500">
            <tr>
              <th className="py-1">Part</th>
              <th className="text-right">Unit price</th>
              <th className="text-right">Invoiced</th>
              <th className="text-right">Already returned</th>
              <th className="text-right">Return</th>
            </tr>
          </thead>
          <tbody>
            {lines.data.map((line) => (
              <tr key={line.invoiceLineId} className="border-b">
                <td className="py-1">
                  {line.name} ({line.sku})
                </td>
                <td className="text-right">{formatMoney(line.unitPrice)}</td>
                <td className="text-right">{line.invoiced}</td>
                <td className="text-right">{line.returned}</td>
                <td className="text-right">
                  <input
                    type="number"
                    min={0}
                    max={line.returnable}
                    disabled={line.returnable === 0}
                    value={quantities[line.invoiceLineId] ?? 0}
                    onChange={(e) =>
                      setQuantities({
                        ...quantities,
                        [line.invoiceLineId]: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                      })
                    }
                    className="w-20 rounded border border-slate-300 px-2 py-0.5 text-right"
                  />
                  <span className="ml-1 text-xs text-slate-500">/ {line.returnable}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit.mutate();
        }}
      >
        <label className="flex flex-1 flex-col">
          <span className="text-xs text-slate-500">Reason</span>
          <input
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. wrong part, box unopened"
            className="rounded border border-slate-300 px-2 py-1"
          />
        </label>
        <span className="pb-1.5">Credit if received: {formatMoney(total)}</span>
        <button
          type="submit"
          disabled={chosen.length === 0 || reason.trim().length < 3 || submit.isPending}
          className="rounded bg-blue-700 px-3 py-1.5 text-white hover:bg-blue-600 disabled:opacity-50"
        >
          Send request
        </button>
      </form>
      {submit.isError && <p className="mt-2 text-red-600">{submit.error.message}</p>}
    </div>
  );
}

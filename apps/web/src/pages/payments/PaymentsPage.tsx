import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatMoney, parseLiraToKurus } from '../../api/money';
import { formatDate } from '../../format/date';
import { InvoiceTable } from '../invoicing/InvoiceParts';
import { PAYMENT_METHODS, Payment, PaymentMethod, paymentsApi } from './paymentsApi';

/**
 * Supplier screen: record a payment received from a workshop. The server
 * allocates it to the oldest open invoices first (FIFO); what is left over is
 * kept as workshop credit and used for the next invoice.
 */
export function PaymentsPage() {
  const [workshopId, setWorkshopId] = useState('');
  const workshops = useQuery({
    queryKey: ['payments', 'workshops'],
    queryFn: paymentsApi.workshops,
  });
  const payments = useQuery({
    queryKey: ['payments', 'list', workshopId],
    queryFn: () => paymentsApi.list(workshopId || undefined),
  });
  const openInvoices = useQuery({
    queryKey: ['invoices', 'workshop', workshopId],
    queryFn: () => paymentsApi.invoicesOf(workshopId),
    enabled: workshopId !== '',
    select: (invoices) => invoices.filter((invoice) => invoice.status !== 'PAID'),
  });

  return (
    <section className="max-w-5xl space-y-8">
      <div>
        <h1 className="mb-4 text-2xl font-semibold">Payments</h1>
        <label className="flex max-w-sm flex-col text-sm">
          <span className="text-xs text-slate-500">Workshop</span>
          <select
            value={workshopId}
            onChange={(e) => setWorkshopId(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1"
          >
            <option value="">All workshops (choose one to record a payment)</option>
            {workshops.data?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {workshopId && (
        <>
          <div>
            <h2 className="mb-3 text-xl font-semibold">
              Open invoices (oldest due date is paid first)
            </h2>
            {openInvoices.isError && <p className="text-red-600">{openInvoices.error.message}</p>}
            {openInvoices.data?.length === 0 && (
              <p className="text-slate-500">
                No open invoices. A payment will be kept as credit for the next invoice.
              </p>
            )}
            {openInvoices.data && openInvoices.data.length > 0 && (
              <InvoiceTable invoices={openInvoices.data} />
            )}
          </div>
          <PaymentForm key={workshopId} workshopId={workshopId} />
        </>
      )}

      <div>
        <h2 className="mb-3 text-xl font-semibold">Recent payments</h2>
        {payments.isError && <p className="text-red-600">{payments.error.message}</p>}
        {payments.data?.length === 0 && <p className="text-slate-500">No payments yet.</p>}
        {payments.data && payments.data.length > 0 && <PaymentTable payments={payments.data} />}
      </div>
    </section>
  );
}

function PaymentForm({ workshopId }: { workshopId: string }) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [receivedAt, setReceivedAt] = useState('');
  const kurus = parseLiraToKurus(amount);

  const record = useMutation({
    mutationFn: () =>
      paymentsApi.record({
        workshopId,
        amount: kurus!,
        method,
        reference: reference.trim() || undefined,
        receivedAt: receivedAt ? new Date(receivedAt).toISOString() : undefined,
      }),
    onSuccess: () => {
      setAmount('');
      setReference('');
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
    },
  });

  return (
    <div className="rounded border border-slate-200 bg-white p-4">
      <h2 className="mb-3 text-lg font-semibold">Record a payment</h2>
      <form
        className="flex flex-wrap items-end gap-2 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          if (kurus !== null) record.mutate();
        }}
      >
        <label className="flex flex-col">
          <span className="text-xs text-slate-500">Amount (TRY)</span>
          <input
            value={amount}
            inputMode="decimal"
            placeholder="e.g. 1.250,50"
            onChange={(e) => setAmount(e.target.value)}
            className="w-36 rounded border border-slate-300 px-2 py-1"
          />
        </label>
        <label className="flex flex-col">
          <span className="text-xs text-slate-500">Method</span>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
            className="rounded border border-slate-300 px-2 py-1"
          >
            {PAYMENT_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-1 flex-col">
          <span className="text-xs text-slate-500">Reference (optional)</span>
          <input
            value={reference}
            maxLength={100}
            onChange={(e) => setReference(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1"
          />
        </label>
        <label className="flex flex-col">
          <span className="text-xs text-slate-500">Received at (empty = now)</span>
          <input
            type="datetime-local"
            value={receivedAt}
            onChange={(e) => setReceivedAt(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1"
          />
        </label>
        <button
          type="submit"
          disabled={kurus === null || record.isPending}
          className="rounded bg-green-700 px-3 py-1.5 text-white hover:bg-green-600 disabled:opacity-50"
        >
          Record payment
        </button>
      </form>
      {amount !== '' && kurus === null && (
        <p className="mt-2 text-sm text-red-600">
          Enter a positive amount with at most 2 decimals, e.g. 10.000,50.
        </p>
      )}
      {record.isError && <p className="mt-2 text-sm text-red-600">{record.error.message}</p>}
      {record.data && <PaymentResult payment={record.data} />}
    </div>
  );
}

/** What the server did with the payment that was just recorded. */
function PaymentResult({ payment }: { payment: Payment }) {
  return (
    <div className="mt-3 rounded bg-green-50 p-3 text-sm">
      <p className="font-medium">Payment of {formatMoney(payment.amount)} recorded.</p>
      <ul className="mt-1 list-disc pl-5">
        {payment.allocations.map((a) => (
          <li key={a.invoiceId}>
            {formatMoney(a.amount)} to invoice {a.invoiceNumber}
          </li>
        ))}
      </ul>
      {payment.unallocatedAmount > 0 && (
        <p className="mt-1">
          {formatMoney(payment.unallocatedAmount)} kept as credit (advance) for the next invoice.
        </p>
      )}
    </div>
  );
}

function PaymentTable({ payments }: { payments: Payment[] }) {
  return (
    <table className="w-full bg-white text-sm">
      <thead className="border-b text-left text-slate-500">
        <tr>
          <th className="py-2">Received</th>
          <th>Workshop</th>
          <th>Method</th>
          <th>Reference</th>
          <th className="text-right">Amount</th>
          <th>Allocated to</th>
          <th className="text-right">Credit left</th>
        </tr>
      </thead>
      <tbody>
        {payments.map((p) => (
          <tr key={p.id} className="border-b align-top">
            <td className="py-2">{formatDate(p.receivedAt)}</td>
            <td>{p.workshopName}</td>
            <td>{PAYMENT_METHODS.find((m) => m.value === p.method)?.label ?? p.method}</td>
            <td>{p.reference ?? '—'}</td>
            <td className="text-right">{formatMoney(p.amount)}</td>
            <td>
              {p.allocations.length === 0
                ? '—'
                : p.allocations.map((a, i) => (
                    <div key={i}>
                      {a.invoiceNumber}: {formatMoney(a.amount)}
                    </div>
                  ))}
            </td>
            <td className="text-right">{formatMoney(p.unallocatedAmount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

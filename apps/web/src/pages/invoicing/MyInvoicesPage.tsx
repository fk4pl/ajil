import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatMoney } from '../../api/money';
import { InvoiceTable } from './InvoiceParts';
import { InvoiceStatus, invoicingApi } from './invoicingApi';

const FILTERS: { label: string; status?: InvoiceStatus }[] = [
  { label: 'All' },
  { label: 'Open', status: 'OPEN' },
  { label: 'Partially paid', status: 'PARTIALLY_PAID' },
  { label: 'Overdue', status: 'OVERDUE' },
  { label: 'Paid', status: 'PAID' },
];

/** Workshop screen: own invoices with due date, open amount and derived status. */
export function MyInvoicesPage() {
  const [filter, setFilter] = useState(FILTERS[0]);
  const invoices = useQuery({
    queryKey: ['invoices', 'mine', filter.status ?? 'ALL'],
    queryFn: () => invoicingApi.list(filter.status),
  });
  const totalOpen = invoices.data?.reduce((sum, invoice) => sum + invoice.openAmount, 0) ?? 0;

  return (
    <section className="max-w-5xl">
      <h1 className="mb-4 text-2xl font-semibold">My invoices</h1>
      <div className="mb-4 flex items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.label}
            onClick={() => setFilter(f)}
            className={`rounded px-3 py-1 text-sm ${f === filter ? 'bg-slate-900 text-white' : 'border border-slate-300 hover:bg-slate-100'}`}
          >
            {f.label}
          </button>
        ))}
        {invoices.data && (
          <span className="ml-auto text-sm text-slate-600">
            Open total: <strong>{formatMoney(totalOpen)}</strong>
          </span>
        )}
      </div>
      {invoices.isLoading && <p className="text-slate-500">Loading…</p>}
      {invoices.isError && <p className="text-red-600">{invoices.error.message}</p>}
      {invoices.data?.length === 0 && <p className="text-slate-500">No invoices.</p>}
      {invoices.data && invoices.data.length > 0 && (
        <InvoiceTable invoices={invoices.data} detailPath="/invoices" />
      )}
    </section>
  );
}

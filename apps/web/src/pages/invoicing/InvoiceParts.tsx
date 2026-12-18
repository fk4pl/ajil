import { formatMoney } from '../../api/money';
import { Invoice, InvoiceStatus } from './invoicingApi';

const STATUS_STYLE: Record<InvoiceStatus, string> = {
  OPEN: 'bg-blue-100 text-blue-800',
  PARTIALLY_PAID: 'bg-amber-100 text-amber-800',
  PAID: 'bg-green-100 text-green-800',
  OVERDUE: 'bg-red-100 text-red-800',
};

export function InvoiceStatusBadge({ invoice }: { invoice: Invoice }) {
  const label =
    invoice.status === 'OVERDUE'
      ? `OVERDUE ${invoice.overdueDays} d`
      : invoice.status.replace('_', ' ');
  return (
    <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[invoice.status]}`}>
      {label}
    </span>
  );
}

export function formatDate(value: string): string {
  return new Date(value).toLocaleDateString();
}

/** One row per invoice; clicking "Lines" shows the invoiced products. */
export function InvoiceTable({
  invoices,
  showWorkshop = false,
}: {
  invoices: Invoice[];
  showWorkshop?: boolean;
}) {
  return (
    <table className="w-full rounded border border-slate-200 bg-white text-sm">
      <thead className="bg-slate-50 text-left text-slate-500">
        <tr>
          <th className="px-3 py-2">Number</th>
          {showWorkshop && <th>Workshop</th>}
          <th>Issued</th>
          <th>Due</th>
          <th className="text-right">Amount</th>
          <th className="text-right">Open</th>
          <th className="px-3">Status</th>
        </tr>
      </thead>
      <tbody>
        {invoices.map((invoice) => (
          <InvoiceRow key={invoice.id} invoice={invoice} showWorkshop={showWorkshop} />
        ))}
      </tbody>
    </table>
  );
}

function InvoiceRow({ invoice, showWorkshop }: { invoice: Invoice; showWorkshop: boolean }) {
  return (
    <tr className="border-t border-slate-100">
      <td className="px-3 py-2">
        <details>
          <summary className="cursor-pointer font-mono">{invoice.number}</summary>
          <InvoiceLines invoice={invoice} />
        </details>
      </td>
      {showWorkshop && <td>{invoice.workshopName}</td>}
      <td>{formatDate(invoice.issueDate)}</td>
      <td>{formatDate(invoice.dueDate)}</td>
      <td className="text-right">{formatMoney(invoice.amount)}</td>
      <td className="text-right font-medium">{formatMoney(invoice.openAmount)}</td>
      <td className="px-3">
        <InvoiceStatusBadge invoice={invoice} />
      </td>
    </tr>
  );
}

function InvoiceLines({ invoice }: { invoice: Invoice }) {
  return (
    <div className="mt-2 min-w-96 text-xs">
      <ul className="space-y-0.5">
        {invoice.lines.map((line) => (
          <li key={line.id}>
            {line.quantity} × {line.name} ({line.sku}) = {formatMoney(line.lineTotal)}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-slate-500">
        Paid {formatMoney(invoice.paidAmount)} · Return credit {formatMoney(invoice.returnedAmount)}
      </p>
    </div>
  );
}

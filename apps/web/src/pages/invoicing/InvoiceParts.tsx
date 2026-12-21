import { Link } from 'react-router';
import { formatMoney } from '../../api/money';
import { formatDate } from '../../format/date';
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

/**
 * One row per invoice; clicking the number shows the invoiced products.
 * With `detailPath`, a "Details" link opens the printable invoice page.
 */
export function InvoiceTable({
  invoices,
  showWorkshop = false,
  detailPath,
}: {
  invoices: Invoice[];
  showWorkshop?: boolean;
  /** Route prefix of the detail page, e.g. "/invoices"; the invoice id is appended. */
  detailPath?: string;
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
          {detailPath && <th className="px-3" />}
        </tr>
      </thead>
      <tbody>
        {invoices.map((invoice) => (
          <InvoiceRow
            key={invoice.id}
            invoice={invoice}
            showWorkshop={showWorkshop}
            detailPath={detailPath}
          />
        ))}
      </tbody>
    </table>
  );
}

function InvoiceRow({
  invoice,
  showWorkshop,
  detailPath,
}: {
  invoice: Invoice;
  showWorkshop: boolean;
  detailPath?: string;
}) {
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
      {detailPath && (
        <td className="px-3 text-right">
          <Link to={`${detailPath}/${invoice.id}`} className="text-blue-700 hover:underline">
            Details
          </Link>
        </td>
      )}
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

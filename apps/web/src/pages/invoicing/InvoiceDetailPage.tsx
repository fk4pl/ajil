import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { formatMoney } from '../../api/money';
import { invoiceHeaderFields, invoiceSummaryRows } from './invoicePrint';
import { Invoice, invoicingApi } from './invoicingApi';

/**
 * One invoice on its own page, laid out so the browser can print it.
 * The `print:` classes hide buttons and links on paper; the page frame
 * (menu and header) is hidden in Layout.
 */
export function InvoiceDetailPage({ backTo, backLabel }: { backTo: string; backLabel: string }) {
  const { invoiceId = '' } = useParams();
  const invoice = useQuery({
    queryKey: ['invoices', invoiceId],
    queryFn: () => invoicingApi.get(invoiceId),
  });

  return (
    <section className="max-w-3xl">
      <div className="mb-4 flex items-center justify-between print:hidden">
        <Link to={backTo} className="text-sm text-slate-500 hover:underline">
          ← {backLabel}
        </Link>
        {invoice.data && (
          <button
            onClick={() => window.print()}
            className="rounded bg-slate-900 px-3 py-1.5 text-sm text-white hover:bg-slate-700"
          >
            Print
          </button>
        )}
      </div>
      {invoice.isLoading && <p className="text-slate-500">Loading…</p>}
      {invoice.isError && <p className="text-red-600">{invoice.error.message}</p>}
      {invoice.data && <PrintableInvoice invoice={invoice.data} />}
    </section>
  );
}

function PrintableInvoice({ invoice }: { invoice: Invoice }) {
  return (
    <article className="rounded border border-slate-200 bg-white p-6 text-sm print:border-0 print:p-0">
      <h1 className="mb-4 text-2xl font-semibold">Invoice {invoice.number}</h1>

      <dl className="mb-6 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1">
        {invoiceHeaderFields(invoice).map((field) => (
          <div key={field.label} className="contents">
            <dt className="text-slate-500 print:text-black">{field.label}</dt>
            <dd className="font-medium">{field.value}</dd>
          </div>
        ))}
      </dl>

      <table className="mb-6 w-full border-collapse">
        <thead className="border-b border-slate-300 text-left text-slate-500 print:text-black">
          <tr>
            <th className="py-1.5 pr-3">SKU</th>
            <th className="pr-3">Product</th>
            <th className="pr-3 text-right">Qty</th>
            <th className="pr-3 text-right">Unit price</th>
            <th className="text-right">Line total</th>
          </tr>
        </thead>
        <tbody>
          {invoice.lines.map((line) => (
            <tr key={line.id} className="border-b border-slate-100 print:break-inside-avoid">
              <td className="py-1.5 pr-3 font-mono">{line.sku}</td>
              <td className="pr-3">{line.name}</td>
              <td className="pr-3 text-right">{line.quantity}</td>
              <td className="pr-3 text-right">{formatMoney(line.unitPrice)}</td>
              <td className="text-right">{formatMoney(line.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="ml-auto grid w-72 grid-cols-[1fr_max-content] gap-y-1 print:break-inside-avoid">
        {invoiceSummaryRows(invoice).map((row, index, rows) => {
          // The last row, the open amount, is what the workshop still owes.
          const last = index === rows.length - 1;
          const border = last ? 'border-t border-slate-300 pt-1 font-semibold' : '';
          return (
            <div key={row.label} className="contents">
              <dt className={border}>{row.label}</dt>
              <dd className={`text-right ${border}`}>{row.value}</dd>
            </div>
          );
        })}
      </dl>
    </article>
  );
}

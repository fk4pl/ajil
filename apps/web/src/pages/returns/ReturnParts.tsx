import type { ReactNode } from 'react';
import { formatMoney } from '../../api/money';
import { formatDate } from '../invoicing/InvoiceParts';
import type { Return, ReturnStatus } from './returnsApi';

const STATUS_STYLE: Record<ReturnStatus, string> = {
  REQUESTED: 'bg-amber-100 text-amber-800',
  APPROVED: 'bg-blue-100 text-blue-800',
  REJECTED: 'bg-red-100 text-red-800',
  RECEIVED: 'bg-green-100 text-green-800',
};

export function ReturnStatusBadge({ status }: { status: ReturnStatus }) {
  return (
    <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>
      {status}
    </span>
  );
}

/** Where the credit of a received return went. */
function CreditDetails({ ret }: { ret: Return }) {
  if (ret.status !== 'RECEIVED') return <>—</>;
  return (
    <div className="text-xs">
      {ret.allocations.map((a, i) => (
        <div key={i}>
          {a.invoiceNumber}: {formatMoney(a.amount)}
        </div>
      ))}
      {ret.unusedCredit > 0 && (
        <div className="text-green-700">{formatMoney(ret.unusedCredit)} kept as credit</div>
      )}
    </div>
  );
}

/** Returns table; `actions` adds a last column (supplier buttons). */
export function ReturnTable({
  returns,
  showWorkshop = false,
  actions,
}: {
  returns: Return[];
  showWorkshop?: boolean;
  actions?: (ret: Return) => ReactNode;
}) {
  return (
    <table className="w-full bg-white text-sm">
      <thead className="border-b text-left text-slate-500">
        <tr>
          <th className="py-2">Requested</th>
          {showWorkshop && <th>Workshop</th>}
          <th>Invoice</th>
          <th>Parts</th>
          <th>Reason</th>
          <th className="text-right">Amount</th>
          <th className="px-3">Status</th>
          <th>Credit applied to</th>
          {actions && <th />}
        </tr>
      </thead>
      <tbody>
        {returns.map((ret) => (
          <tr key={ret.id} className="border-b align-top">
            <td className="py-2">{formatDate(ret.createdAt)}</td>
            {showWorkshop && <td>{ret.workshopName}</td>}
            <td>{ret.invoiceNumber}</td>
            <td className="text-xs">
              {ret.lines.map((line) => (
                <div key={line.invoiceLineId}>
                  {line.quantity} × {line.name} ({line.sku})
                </div>
              ))}
            </td>
            <td className="max-w-48 text-xs">
              {ret.reason}
              {ret.rejectionReason && (
                <div className="text-red-700">Rejected: {ret.rejectionReason}</div>
              )}
            </td>
            <td className="text-right">{formatMoney(ret.totalAmount)}</td>
            <td className="px-3">
              <ReturnStatusBadge status={ret.status} />
            </td>
            <td>
              <CreditDetails ret={ret} />
            </td>
            {actions && <td className="py-2">{actions(ret)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

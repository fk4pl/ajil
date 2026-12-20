import { formatMoney } from '../../api/money';
import { CreditCheckSnapshot, Order, OrderStatus } from './ordersApi';
import { formatDateTime } from '../../format/date';

const STATUS_STYLE: Record<OrderStatus, string> = {
  PENDING_APPROVAL: 'bg-amber-100 text-amber-800',
  APPROVED: 'bg-blue-100 text-blue-800',
  DELIVERED: 'bg-green-100 text-green-800',
  REJECTED: 'bg-red-100 text-red-800',
  CANCELLED: 'bg-slate-200 text-slate-700',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>
      {status.replace('_', ' ')}
    </span>
  );
}

export function OrderLines({ order }: { order: Order }) {
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-slate-500">
        <tr>
          <th className="py-1">SKU</th>
          <th>Product</th>
          <th className="text-right">Qty</th>
          <th className="text-right">Unit price</th>
          <th className="text-right">Total</th>
        </tr>
      </thead>
      <tbody>
        {order.lines.map((line) => (
          <tr key={line.productId} className="border-t border-slate-100">
            <td className="py-1 font-mono text-xs">{line.sku}</td>
            <td>{line.name}</td>
            <td className="text-right">{line.quantity}</td>
            <td className="text-right">{formatMoney(line.unitPrice)}</td>
            <td className="text-right">{formatMoney(line.lineTotal)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Limit, exposure, available and the result of every credit rule. */
export function CreditCheckDetails({ snapshot }: { snapshot: CreditCheckSnapshot }) {
  return (
    <div className="rounded border border-slate-200 bg-slate-50 p-3 text-sm">
      <dl className="mb-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
        <Figure label="Credit limit" value={formatMoney(snapshot.limit)} />
        <Figure label="Exposure" value={formatMoney(snapshot.exposure)} />
        <Figure label="Available" value={formatMoney(snapshot.available)} />
        <Figure label="Order total" value={formatMoney(snapshot.orderTotal)} />
      </dl>
      <ul className="space-y-1">
        {snapshot.rules.map((rule) => (
          <li key={rule.rule} className={rule.passed ? 'text-green-700' : 'text-red-700'}>
            {rule.passed ? '✓' : '✗'} <strong>{rule.rule}</strong>
            {rule.message ? `: ${rule.message}` : ''}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-500">
        Policy version {snapshot.policyVersion}
        {snapshot.checkedAt ? `, checked ${formatDateTime(snapshot.checkedAt)}` : ''}
      </p>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

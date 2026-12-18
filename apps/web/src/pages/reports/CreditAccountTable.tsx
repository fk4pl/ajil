import type { ReactNode } from 'react';
import { formatMoney } from '../../api/money';
import type { CreditAccountOverview } from './reportsApi';

/** Limit, exposure and available credit per workshop; rows near the limit are highlighted. */
export function CreditAccountTable({
  accounts,
  actions,
}: {
  accounts: CreditAccountOverview[];
  actions?: (account: CreditAccountOverview) => ReactNode;
}) {
  return (
    <table className="w-full bg-white text-sm">
      <thead className="border-b text-left text-slate-500">
        <tr>
          <th className="p-2">Workshop</th>
          <th className="p-2">Status</th>
          <th className="p-2 text-right">Limit</th>
          <th className="p-2 text-right">Balance</th>
          <th className="p-2 text-right">Approved, not delivered</th>
          <th className="p-2 text-right">Exposure</th>
          <th className="p-2 text-right">Available</th>
          <th className="p-2 text-right">Usage</th>
          {actions && <th className="p-2" />}
        </tr>
      </thead>
      <tbody>
        {accounts.map((a) => (
          <tr key={a.workshopId} className={`border-b ${a.nearLimit ? 'bg-amber-50' : ''}`}>
            <td className="p-2 font-medium">{a.workshopName}</td>
            <td className="p-2">{a.workshopStatus}</td>
            <td className="p-2 text-right">{formatMoney(a.creditLimit)}</td>
            <td className="p-2 text-right">{formatMoney(a.ledgerBalance)}</td>
            <td className="p-2 text-right">{formatMoney(a.approvedNotDelivered)}</td>
            <td className="p-2 text-right">{formatMoney(a.exposure)}</td>
            <td className={`p-2 text-right ${a.available < 0 ? 'text-red-700' : ''}`}>
              {formatMoney(a.available)}
            </td>
            <td className={`p-2 text-right ${a.nearLimit ? 'font-semibold text-amber-800' : ''}`}>
              {a.usagePercent}%
            </td>
            {actions && <td className="p-2 text-right">{actions(a)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

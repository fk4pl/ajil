import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatMoney, parseLiraToKurus } from '../../api/money';
import { useAuth } from '../../auth/AuthContext';
import { CreditAccountTable } from '../reports/CreditAccountTable';
import { CreditAccountOverview, reportsApi } from '../reports/reportsApi';
import { creditApi } from './creditApi';

/**
 * Supplier screen: every workshop's limit, exposure and available credit.
 * An admin can change a limit (with a reason); every change is kept in the
 * limit history. A new limit only affects later credit checks: existing
 * invoices and their due dates do not change.
 */
export function WorkshopsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'SUPPLIER_ADMIN';
  const [selected, setSelected] = useState<CreditAccountOverview | null>(null);
  const accounts = useQuery({
    queryKey: ['reports', 'credit-accounts'],
    queryFn: reportsApi.creditAccounts,
  });

  return (
    <section className="max-w-6xl space-y-6">
      <h1 className="text-2xl font-semibold">Workshops and credit accounts</h1>
      {accounts.isError && <p className="text-red-600">{accounts.error.message}</p>}
      {accounts.data && (
        <CreditAccountTable
          accounts={accounts.data}
          actions={(a) => (
            <button
              onClick={() => setSelected(a)}
              className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-100"
            >
              {isAdmin ? 'Change limit / history' : 'Limit history'}
            </button>
          )}
        />
      )}
      {selected && (
        <LimitPanel
          key={selected.workshopId}
          account={accounts.data?.find((a) => a.workshopId === selected.workshopId) ?? selected}
          canEdit={isAdmin}
        />
      )}
    </section>
  );
}

function LimitPanel({ account, canEdit }: { account: CreditAccountOverview; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [limit, setLimit] = useState('');
  const [reason, setReason] = useState('');
  const kurus = parseLiraToKurus(limit);
  const history = useQuery({
    queryKey: ['credit', 'limit-history', account.workshopId],
    queryFn: () => creditApi.limitHistory(account.workshopId),
  });
  const change = useMutation({
    mutationFn: () => creditApi.changeLimit(account.workshopId, kurus!, reason.trim()),
    onSuccess: () => {
      setLimit('');
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['reports'] });
      queryClient.invalidateQueries({ queryKey: ['credit', 'limit-history', account.workshopId] });
    },
  });

  return (
    <div className="space-y-4 rounded border border-slate-200 bg-white p-4">
      <h2 className="text-lg font-semibold">
        {account.workshopName}: limit {formatMoney(account.creditLimit)}
      </h2>
      {canEdit && (
        <form
          className="flex flex-wrap items-end gap-2 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            if (kurus !== null && reason.trim().length >= 3) change.mutate();
          }}
        >
          <label className="flex flex-col">
            <span className="text-xs text-slate-500">New limit (TRY)</span>
            <input
              value={limit}
              inputMode="decimal"
              onChange={(e) => setLimit(e.target.value)}
              className="w-40 rounded border border-slate-300 px-2 py-1"
            />
          </label>
          <label className="flex flex-1 flex-col">
            <span className="text-xs text-slate-500">Reason (kept in the history)</span>
            <input
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
              className="rounded border border-slate-300 px-2 py-1"
            />
          </label>
          <button
            type="submit"
            disabled={kurus === null || reason.trim().length < 3 || change.isPending}
            className="rounded bg-green-700 px-3 py-1.5 text-white hover:bg-green-600 disabled:opacity-50"
          >
            Change limit
          </button>
        </form>
      )}
      {limit !== '' && kurus === null && (
        <p className="text-sm text-red-600">
          Enter a positive amount with at most 2 decimals, e.g. 10.000,50.
        </p>
      )}
      {change.isError && <p className="text-sm text-red-600">{change.error.message}</p>}

      <div>
        <h3 className="mb-2 font-medium">Limit history</h3>
        {history.data?.length === 0 && <p className="text-sm text-slate-500">No changes yet.</p>}
        {history.data && history.data.length > 0 && (
          <table className="w-full text-sm">
            <thead className="border-b text-left text-slate-500">
              <tr>
                <th className="p-2">Date</th>
                <th className="p-2 text-right">Old limit</th>
                <th className="p-2 text-right">New limit</th>
                <th className="p-2">Reason</th>
                <th className="p-2">Changed by</th>
              </tr>
            </thead>
            <tbody>
              {history.data.map((h) => (
                <tr key={h.id} className="border-b">
                  <td className="p-2">{new Date(h.changedAt).toLocaleString()}</td>
                  <td className="p-2 text-right">{formatMoney(h.oldLimit)}</td>
                  <td className="p-2 text-right">{formatMoney(h.newLimit)}</td>
                  <td className="p-2">{h.reason}</td>
                  <td className="p-2">{h.changedByName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

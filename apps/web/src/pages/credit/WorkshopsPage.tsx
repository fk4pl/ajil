import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { formatMoney, kurusToLiraText, parseLiraToKurus } from '../../api/money';
import { useAuth } from '../../auth/AuthContext';
import { CreditAccountTable } from '../reports/CreditAccountTable';
import { CreditAccountOverview, reportsApi } from '../reports/reportsApi';
import { creditApi, WorkshopStatus } from './creditApi';
import { formatDateTime } from '../../format/date';

/**
 * Supplier screen: every workshop's limit, payment term, exposure and
 * available credit. An admin can change the limit and the payment term (with
 * a reason); every change is kept in the history. A new limit only affects
 * later credit checks and a new term only later invoices: existing invoices
 * and their due dates do not change.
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
            <div className="flex gap-1">
              <button
                onClick={() => setSelected(a)}
                className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-100"
              >
                {isAdmin ? 'Change terms / history' : 'Terms history'}
              </button>
              <Link
                to={`/supplier/workshops/${a.workshopId}/statement`}
                className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-100"
              >
                Statement
              </Link>
            </div>
          )}
        />
      )}
      {selected && (
        <>
          <LimitPanel
            key={selected.workshopId}
            account={accounts.data?.find((a) => a.workshopId === selected.workshopId) ?? selected}
            canEdit={isAdmin}
          />
          {isAdmin && (
            <StatusPanel
              key={`status-${selected.workshopId}`}
              account={accounts.data?.find((a) => a.workshopId === selected.workshopId) ?? selected}
            />
          )}
        </>
      )}
    </section>
  );
}

function LimitPanel({ account, canEdit }: { account: CreditAccountOverview; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [limit, setLimit] = useState(kurusToLiraText(account.creditLimit));
  const [term, setTerm] = useState(String(account.paymentTermDays));
  const [reason, setReason] = useState('');
  const kurus = limit.trim() === '0' ? 0 : parseLiraToKurus(limit);
  const termDays = /^\d{1,3}$/.test(term) && Number(term) <= 365 ? Number(term) : null;
  const history = useQuery({
    queryKey: ['credit', 'limit-history', account.workshopId],
    queryFn: () => creditApi.limitHistory(account.workshopId),
  });
  const change = useMutation({
    mutationFn: () =>
      creditApi.changeTerms(account.workshopId, {
        newLimit: kurus!,
        paymentTermDays: termDays!,
        reason: reason.trim(),
      }),
    onSuccess: () => {
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['reports'] });
      queryClient.invalidateQueries({ queryKey: ['credit', 'limit-history', account.workshopId] });
    },
  });

  return (
    <div className="space-y-4 rounded border border-slate-200 bg-white p-4">
      <h2 className="text-lg font-semibold">
        {account.workshopName}: limit {formatMoney(account.creditLimit)}, payment term{' '}
        {account.paymentTermDays} days
      </h2>
      {canEdit && (
        <form
          className="flex flex-wrap items-end gap-2 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            if (kurus !== null && termDays !== null && reason.trim().length >= 3) change.mutate();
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
          <label className="flex flex-col">
            <span className="text-xs text-slate-500">Payment term (days)</span>
            <input
              value={term}
              inputMode="numeric"
              onChange={(e) => setTerm(e.target.value)}
              className="w-24 rounded border border-slate-300 px-2 py-1"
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
            disabled={
              kurus === null || termDays === null || reason.trim().length < 3 || change.isPending
            }
            className="rounded bg-green-700 px-3 py-1.5 text-white hover:bg-green-600 disabled:opacity-50"
          >
            Save terms
          </button>
        </form>
      )}
      {canEdit && (
        <p className="text-xs text-slate-500">
          Existing invoices keep their due dates; the new term applies to invoices issued from now
          on.
        </p>
      )}
      {limit !== '' && kurus === null && (
        <p className="text-sm text-red-600">
          Enter an amount with at most 2 decimals, e.g. 10.000,50 (0 = no credit).
        </p>
      )}
      {term !== '' && termDays === null && (
        <p className="text-sm text-red-600">Enter a payment term between 0 and 365 days.</p>
      )}
      {change.isError && <p className="text-sm text-red-600">{change.error.message}</p>}

      <div>
        <h3 className="mb-2 font-medium">Terms history</h3>
        {history.data?.length === 0 && <p className="text-sm text-slate-500">No changes yet.</p>}
        {history.data && history.data.length > 0 && (
          <table className="w-full text-sm">
            <thead className="border-b text-left text-slate-500">
              <tr>
                <th className="p-2">Date</th>
                <th className="p-2 text-right">Old limit</th>
                <th className="p-2 text-right">New limit</th>
                <th className="p-2 text-right">Term (days)</th>
                <th className="p-2">Reason</th>
                <th className="p-2">Changed by</th>
              </tr>
            </thead>
            <tbody>
              {history.data.map((h) => (
                <tr key={h.id} className="border-b">
                  <td className="p-2">{formatDateTime(h.changedAt)}</td>
                  <td className="p-2 text-right">{formatMoney(h.oldLimit)}</td>
                  <td className="p-2 text-right">{formatMoney(h.newLimit)}</td>
                  <td className="p-2 text-right">
                    {h.oldPaymentTermDays === h.newPaymentTermDays
                      ? h.newPaymentTermDays
                      : `${h.oldPaymentTermDays} → ${h.newPaymentTermDays}`}
                  </td>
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

const STATUSES: { value: WorkshopStatus; label: string }[] = [
  { value: 'ACTIVE', label: 'Active: orders can be approved' },
  { value: 'ON_HOLD', label: 'On hold: new orders are rejected' },
  { value: 'BLOCKED', label: 'Blocked: new orders are rejected' },
];

/** Admin only: change the workshop's status with a reason (kept in the audit log). */
function StatusPanel({ account }: { account: CreditAccountOverview }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<WorkshopStatus>(account.workshopStatus);
  const [reason, setReason] = useState('');
  const change = useMutation({
    mutationFn: () => creditApi.changeStatus(account.workshopId, status, reason.trim()),
    onSuccess: () => {
      setReason('');
      return queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
  });
  const unchanged = status === account.workshopStatus;

  return (
    <div className="space-y-3 rounded border border-slate-200 bg-white p-4">
      <h2 className="text-lg font-semibold">
        {account.workshopName}: status {account.workshopStatus.replace('_', ' ')}
      </h2>
      <form
        className="flex flex-wrap items-end gap-2 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          if (!unchanged && reason.trim().length >= 3) change.mutate();
        }}
      >
        <label className="flex flex-col">
          <span className="text-xs text-slate-500">New status</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as WorkshopStatus)}
            className="rounded border border-slate-300 px-2 py-1"
          >
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-1 flex-col">
          <span className="text-xs text-slate-500">Reason (kept in the audit log)</span>
          <input
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1"
          />
        </label>
        <button
          type="submit"
          disabled={unchanged || reason.trim().length < 3 || change.isPending}
          className="rounded bg-slate-900 px-3 py-1.5 text-white hover:bg-slate-700 disabled:opacity-50"
        >
          Change status
        </button>
      </form>
      <p className="text-xs text-slate-500">
        Orders already approved and existing invoices are not affected.
      </p>
      {change.isError && <p className="text-sm text-red-600">{change.error.message}</p>}
      {change.isSuccess && (
        <p className="text-sm text-green-700">
          Status changed from {change.data.oldStatus} to {change.data.newStatus}.
        </p>
      )}
    </div>
  );
}

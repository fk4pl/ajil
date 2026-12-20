import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { formatMoney } from '../../api/money';
import { useAuth } from '../../auth/AuthContext';
import { formatDate } from '../../format/date';
import { CreditAccountTable } from './CreditAccountTable';
import { reportsApi } from './reportsApi';

/** Supplier home screen: receivables, overdue amount, pending approvals, workshops near their limit. */
export function DashboardPage() {
  const { user } = useAuth();
  const dashboard = useQuery({ queryKey: ['reports', 'dashboard'], queryFn: reportsApi.dashboard });
  const d = dashboard.data;

  return (
    <section className="max-w-6xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        {user?.role === 'SUPPLIER_ADMIN' && <RunRemindersButton />}
      </div>
      {dashboard.isError && <p className="text-red-600">{dashboard.error.message}</p>}
      {d && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              label="Total receivables"
              value={formatMoney(d.totalReceivables)}
              note={
                d.totalAdvances > 0 ? `${formatMoney(d.totalAdvances)} held as advances` : undefined
              }
            />
            <StatTile
              label="Overdue amount"
              value={formatMoney(d.overdueAmount)}
              note={`${d.overdueInvoiceCount} overdue invoice(s)`}
              alert={d.overdueAmount > 0}
            />
            <StatTile
              label="Pending approvals"
              value={String(d.pendingApprovals)}
              link={{ to: '/supplier/orders', text: 'Review orders' }}
            />
            <StatTile
              label="Workshops near their limit"
              value={String(d.workshopsNearLimit.length)}
              note={`At or above ${d.nearLimitPercent}% of the limit`}
              alert={d.workshopsNearLimit.length > 0}
            />
          </div>
          <div>
            <h2 className="mb-3 text-xl font-semibold">Workshops near their limit</h2>
            {d.workshopsNearLimit.length === 0 ? (
              <p className="text-slate-500">No workshop is near its credit limit.</p>
            ) : (
              <CreditAccountTable accounts={d.workshopsNearLimit} />
            )}
          </div>
          <p className="text-xs text-slate-400">
            Figures for {formatDate(d.date)} (Europe/Istanbul).
          </p>
        </>
      )}
    </section>
  );
}

function StatTile(props: {
  label: string;
  value: string;
  note?: string;
  alert?: boolean;
  link?: { to: string; text: string };
}) {
  return (
    <div
      className={`rounded border bg-white p-4 ${props.alert ? 'border-red-300' : 'border-slate-200'}`}
    >
      <p className="text-xs uppercase text-slate-500">{props.label}</p>
      <p className={`mt-1 text-2xl font-semibold ${props.alert ? 'text-red-700' : ''}`}>
        {props.value}
      </p>
      {props.note && <p className="mt-1 text-xs text-slate-500">{props.note}</p>}
      {props.link && (
        <Link to={props.link.to} className="mt-1 inline-block text-xs text-blue-700 underline">
          {props.link.text}
        </Link>
      )}
    </div>
  );
}

/**
 * Demo helper for the admin: runs the daily reminder job immediately instead
 * of waiting for 08:00. Running it again on the same day creates nothing new.
 */
function RunRemindersButton() {
  const queryClient = useQueryClient();
  const run = useMutation({
    mutationFn: reportsApi.runReminders,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  return (
    <div className="text-right text-sm">
      <button
        onClick={() => run.mutate()}
        disabled={run.isPending}
        className="rounded bg-slate-800 px-3 py-1.5 text-white hover:bg-slate-700 disabled:opacity-50"
      >
        {run.isPending ? 'Running…' : 'Run reminder job now'}
      </button>
      {run.isError && <p className="mt-1 text-red-600">{run.error.message}</p>}
      {run.data && (
        <p className="mt-1 text-slate-600">
          {run.data.dueSoonInvoices} due soon, {run.data.overdueInvoices} overdue,{' '}
          {run.data.notificationsCreated} new notification(s)
          {run.data.notificationsCreated === 0 && ' (already sent today)'}.
        </p>
      )}
    </div>
  );
}

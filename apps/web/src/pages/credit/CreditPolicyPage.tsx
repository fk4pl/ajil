import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../auth/AuthContext';
import { creditApi } from './creditApi';
import { formatDateTime } from '../../format/date';

/**
 * Supplier screen: the credit policy versions. A change is saved as a new
 * version that starts now or later (never in the past); old versions stay as
 * they were, so every past decision can still be explained.
 */
export function CreditPolicyPage() {
  const { user } = useAuth();
  const policies = useQuery({ queryKey: ['credit', 'policies'], queryFn: creditApi.policies });
  const active = policies.data?.find((p) => p.active);

  return (
    <section className="max-w-5xl space-y-6">
      <h1 className="text-2xl font-semibold">Credit policy</h1>
      {policies.isError && <p className="text-red-600">{policies.error.message}</p>}
      {policies.data && (
        <table className="w-full bg-white text-sm">
          <thead className="border-b text-left text-slate-500">
            <tr>
              <th className="p-2">Version</th>
              <th className="p-2">Effective from</th>
              <th className="p-2 text-right">Default term for new accounts (days)</th>
              <th className="p-2 text-right">Max overdue before hold (days)</th>
              <th className="p-2 text-right">Due-soon reminder (days)</th>
              <th className="p-2">Created by</th>
            </tr>
          </thead>
          <tbody>
            {policies.data.map((p) => (
              <tr key={p.id} className={`border-b ${p.active ? 'bg-green-50' : ''}`}>
                <td className="p-2 font-medium">
                  v{p.version}
                  {p.active && (
                    <span className="ml-2 rounded bg-green-700 px-1.5 text-xs text-white">
                      in force
                    </span>
                  )}
                </td>
                <td className="p-2">{formatDateTime(p.effectiveFrom)}</td>
                <td className="p-2 text-right">{p.defaultPaymentTermDays}</td>
                <td className="p-2 text-right">{p.maxOverdueDaysBeforeHold}</td>
                <td className="p-2 text-right">{p.dueSoonReminderDays}</td>
                <td className="p-2">{p.createdByName}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {user?.role === 'SUPPLIER_ADMIN' && policies.data && (
        <NewVersionForm
          key={active?.id ?? 'none'}
          initial={{
            defaultPaymentTermDays: active?.defaultPaymentTermDays ?? 30,
            maxOverdueDaysBeforeHold: active?.maxOverdueDaysBeforeHold ?? 15,
            dueSoonReminderDays: active?.dueSoonReminderDays ?? 3,
          }}
        />
      )}
    </section>
  );
}

type Values = {
  defaultPaymentTermDays: number;
  maxOverdueDaysBeforeHold: number;
  dueSoonReminderDays: number;
};

const FIELDS: { key: keyof Values; label: string; max: number }[] = [
  {
    key: 'defaultPaymentTermDays',
    label: 'Default payment term for new accounts (days)',
    max: 365,
  },
  { key: 'maxOverdueDaysBeforeHold', label: 'Max overdue before hold (days)', max: 365 },
  { key: 'dueSoonReminderDays', label: 'Due-soon reminder (days)', max: 60 },
];

function NewVersionForm({ initial }: { initial: Values }) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState(initial);
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const create = useMutation({
    mutationFn: () =>
      creditApi.createPolicyVersion({
        ...values,
        effectiveFrom: effectiveFrom ? new Date(effectiveFrom).toISOString() : undefined,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['credit', 'policies'] }),
  });

  return (
    <div className="rounded border border-slate-200 bg-white p-4">
      <h2 className="mb-1 text-lg font-semibold">New policy version</h2>
      <p className="mb-3 text-sm text-slate-500">
        Applies to credit checks and reminders from its start date. Due dates of existing invoices
        do not change.
      </p>
      <form
        className="flex flex-wrap items-end gap-2 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        {FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col">
            <span className="text-xs text-slate-500">{f.label}</span>
            <input
              type="number"
              min={0}
              max={f.max}
              required
              value={values[f.key]}
              onChange={(e) => setValues({ ...values, [f.key]: Number(e.target.value) })}
              className="w-40 rounded border border-slate-300 px-2 py-1"
            />
          </label>
        ))}
        <label className="flex flex-col">
          <span className="text-xs text-slate-500">Effective from (empty = now)</span>
          <input
            type="datetime-local"
            value={effectiveFrom}
            onChange={(e) => setEffectiveFrom(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1"
          />
        </label>
        <button
          type="submit"
          disabled={create.isPending}
          className="rounded bg-green-700 px-3 py-1.5 text-white hover:bg-green-600 disabled:opacity-50"
        >
          Save as new version
        </button>
      </form>
      {create.isError && <p className="mt-2 text-sm text-red-600">{create.error.message}</p>}
      {create.data && (
        <p className="mt-2 text-sm text-green-700">Version {create.data.version} saved.</p>
      )}
    </div>
  );
}

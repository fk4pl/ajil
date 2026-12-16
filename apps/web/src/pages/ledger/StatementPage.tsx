import { useQuery } from '@tanstack/react-query';
import { formatMoney } from '../../api/money';
import { ledgerApi } from './ledgerApi';

/** Shows an amount, or nothing for zero, so debit and credit columns stay readable. */
const amountOrBlank = (kurus: number) => (kurus === 0 ? '' : formatMoney(kurus));

/** Workshop screen: every ledger entry with a running balance. */
export function StatementPage() {
  const statement = useQuery({ queryKey: ['statement'], queryFn: ledgerApi.statement });
  const data = statement.data;

  return (
    <section className="max-w-5xl">
      <h1 className="mb-4 text-2xl font-semibold">Account statement</h1>
      {statement.isLoading && <p className="text-slate-500">Loading…</p>}
      {statement.isError && <p className="text-red-600">{statement.error.message}</p>}
      {data && (
        <>
          <p className="mb-4 text-lg">
            Current balance: <strong>{formatMoney(data.closingBalance)}</strong>
            {data.closingBalance < 0 && (
              <span className="ml-2 text-sm text-green-700">(credit in your favour)</span>
            )}
          </p>
          {data.rows.length === 0 ? (
            <p className="text-slate-500">No entries yet.</p>
          ) : (
            <table className="w-full rounded border border-slate-200 bg-white text-sm">
              <thead className="bg-slate-50 text-left text-slate-500">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th>Description</th>
                  <th className="text-right">Debit</th>
                  <th className="text-right">Credit</th>
                  <th className="px-3 text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.entryId} className="border-t border-slate-100">
                    <td className="px-3 py-1.5">{new Date(row.date).toLocaleDateString()}</td>
                    <td>{row.description}</td>
                    <td className="text-right">{amountOrBlank(row.debit)}</td>
                    <td className="text-right">{amountOrBlank(row.credit)}</td>
                    <td className="px-3 text-right font-medium">{formatMoney(row.balance)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-300 font-medium">
                <tr>
                  <td className="px-3 py-2" colSpan={2}>
                    Total
                  </td>
                  <td className="text-right">{formatMoney(data.totalDebit)}</td>
                  <td className="text-right">{formatMoney(data.totalCredit)}</td>
                  <td className="px-3 text-right">{formatMoney(data.closingBalance)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </>
      )}
    </section>
  );
}

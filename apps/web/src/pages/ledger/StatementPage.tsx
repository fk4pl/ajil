import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { formatMoney } from '../../api/money';
import { reportsApi } from '../reports/reportsApi';
import { ledgerApi, Statement } from './ledgerApi';
import { formatDate } from '../../format/date';
import { buildStatementCsv, downloadCsv, statementCsvFileName } from './statementCsv';

/** Shows an amount, or nothing for zero, so debit and credit columns stay readable. */
const amountOrBlank = (kurus: number) => (kurus === 0 ? '' : formatMoney(kurus));

/** Workshop screen: every ledger entry of the own workshop with a running balance. */
export function StatementPage() {
  const statement = useQuery({ queryKey: ['statement'], queryFn: () => ledgerApi.statement() });

  return (
    <section className="max-w-5xl">
      <h1 className="mb-4 text-2xl font-semibold">Account statement</h1>
      {statement.isLoading && <p className="text-slate-500">Loading…</p>}
      {statement.isError && <p className="text-red-600">{statement.error.message}</p>}
      {statement.data && <StatementView data={statement.data} favourText="in your favour" />}
    </section>
  );
}

/** Supplier screen: the statement of the workshop chosen on Workshops & credit. */
export function SupplierStatementPage() {
  const { workshopId = '' } = useParams();
  const statement = useQuery({
    queryKey: ['statement', workshopId],
    queryFn: () => ledgerApi.statement(workshopId),
  });
  const accounts = useQuery({
    queryKey: ['reports', 'credit-accounts'],
    queryFn: reportsApi.creditAccounts,
  });
  const name = accounts.data?.find((a) => a.workshopId === workshopId)?.workshopName;

  return (
    <section className="max-w-5xl">
      <Link to="/supplier/workshops" className="text-sm text-slate-500 hover:underline">
        ← Workshops &amp; credit
      </Link>
      <h1 className="mb-4 text-2xl font-semibold">Account statement{name ? `: ${name}` : ''}</h1>
      {statement.isLoading && <p className="text-slate-500">Loading…</p>}
      {statement.isError && <p className="text-red-600">{statement.error.message}</p>}
      {statement.data && (
        <StatementView
          data={statement.data}
          favourText="in the workshop's favour"
          workshopName={name}
        />
      )}
    </section>
  );
}

interface StatementViewProps {
  data: Statement;
  favourText: string;
  /** Supplier view only: added to the CSV file name. */
  workshopName?: string;
}

function StatementView({ data, favourText, workshopName }: StatementViewProps) {
  const downloadStatement = () =>
    downloadCsv(statementCsvFileName(new Date(), workshopName), buildStatementCsv(data));

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-4">
        <p className="text-lg">
          Current balance: <strong>{formatMoney(data.closingBalance)}</strong>
          {data.closingBalance < 0 && (
            <span className="ml-2 text-sm text-green-700">(credit {favourText})</span>
          )}
        </p>
        {data.rows.length > 0 && (
          <button
            onClick={downloadStatement}
            className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
          >
            Download CSV
          </button>
        )}
      </div>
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
                <td className="px-3 py-1.5">{formatDate(row.date)}</td>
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
  );
}

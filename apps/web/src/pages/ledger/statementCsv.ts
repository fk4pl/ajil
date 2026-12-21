/**
 * Builds the account statement as a CSV file that opens correctly in Excel.
 *
 * - The text starts with a UTF-8 byte order mark (BOM), so Excel reads it as
 *   UTF-8 and shows Turkish characters (ş, ğ, ı, İ, ö, ü, ç) correctly.
 * - Columns are separated by ";" because Turkish Excel uses "," as the decimal
 *   separator; amounts are written as "1250,50" so Excel reads them as numbers.
 * - Pure functions with no browser APIs, so they are unit-tested with node:test.
 */
import { formatDate } from '../../format/date.ts';
import type { Statement } from './ledgerApi.ts';

const BOM = '\uFEFF';
const SEPARATOR = ';';
const LINE_END = '\r\n'; // CSV standard (RFC 4180) line ending
const HEADER = ['Date', 'Description', 'Debit', 'Credit', 'Balance'];

// Excel runs a cell starting with one of these as a formula ("CSV injection").
const FORMULA_START = /^[=+\-@\t\r]/;

/** Integer kuruş to "1250,50" or "-1250,50": no currency sign, no thousands dots. */
export function kurusToCsvAmount(kurus: number): string {
  const sign = kurus < 0 ? '-' : '';
  const abs = Math.abs(kurus);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}

/** Debit and credit stay empty for zero, the same as the statement table. */
function amountOrBlank(kurus: number): string {
  return kurus === 0 ? '' : kurusToCsvAmount(kurus);
}

/** Free text: neutralise formulas, then quote if it contains ";", quotes or line breaks. */
function textCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[;"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function line(cells: string[]): string {
  return cells.join(SEPARATOR) + LINE_END;
}

/** The whole statement, one row per ledger entry, plus a closing total row. */
export function buildStatementCsv(statement: Statement): string {
  const rows = statement.rows.map((row) =>
    line([
      formatDate(row.date),
      textCell(row.description),
      amountOrBlank(row.debit),
      amountOrBlank(row.credit),
      kurusToCsvAmount(row.balance),
    ]),
  );
  const total = line([
    '',
    'Total',
    kurusToCsvAmount(statement.totalDebit),
    kurusToCsvAmount(statement.totalCredit),
    kurusToCsvAmount(statement.closingBalance),
  ]);
  return BOM + line(HEADER) + rows.join('') + total;
}

/** "statement-2026-12-21.csv", or "statement-Usta-Oto-2026-12-21.csv" with a workshop name. */
export function statementCsvFileName(today: Date, workshopName?: string): string {
  const date = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-');
  // Spaces and characters that are not allowed in file names become "-".
  const name = workshopName
    ?.trim()
    .replace(/[\s\\/:*?"<>|]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return name ? `statement-${name}-${date}.csv` : `statement-${date}.csv`;
}

/** Lets the browser save the text as a file (a temporary link with the download attribute). */
export function downloadCsv(fileName: string, csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

import { api } from '../../api/client';

/** Amounts are integer kuruş; debit and credit are both positive. */
export interface StatementRow {
  entryId: string;
  date: string;
  type: 'INVOICE' | 'PAYMENT' | 'RETURN_CREDIT' | 'REVERSAL';
  description: string;
  referenceId: string;
  debit: number;
  credit: number;
  balance: number;
}

export interface Statement {
  workshopId: string;
  rows: StatementRow[];
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
}

export const ledgerApi = {
  /** Workshop users always get their own statement. */
  statement: () => api.get<Statement>('/ledger/statement'),
};

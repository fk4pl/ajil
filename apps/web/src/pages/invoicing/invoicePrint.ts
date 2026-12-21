/**
 * The labels and values of a printed invoice, kept apart from the React page
 * so they are plain functions that can be unit-tested with node:test.
 * Amounts arrive as integer kuruş and are only formatted here, for display.
 */
import { formatMoney } from '../../api/money.ts';
import { formatDate } from '../../format/date.ts';
import type { Invoice } from './invoicingApi.ts';

export interface PrintField {
  label: string;
  value: string;
}

/** "Overdue (12 days)", "Partially paid", "Paid" or "Open". */
export function invoiceStatusText(invoice: Invoice): string {
  switch (invoice.status) {
    case 'OVERDUE':
      return `Overdue (${invoice.overdueDays} ${invoice.overdueDays === 1 ? 'day' : 'days'})`;
    case 'PARTIALLY_PAID':
      return 'Partially paid';
    case 'PAID':
      return 'Paid';
    case 'OPEN':
      return 'Open';
  }
}

/** The block at the top of the invoice: who, which invoice, and when it is due. */
export function invoiceHeaderFields(invoice: Invoice): PrintField[] {
  return [
    { label: 'Invoice number', value: invoice.number },
    { label: 'Issue date', value: formatDate(invoice.issueDate) },
    { label: 'Due date', value: formatDate(invoice.dueDate) },
    { label: 'Workshop', value: invoice.workshopName },
    { label: 'Status', value: invoiceStatusText(invoice) },
  ];
}

/** The block under the lines: total, what was settled, and what is still open. */
export function invoiceSummaryRows(invoice: Invoice): PrintField[] {
  return [
    { label: 'Total', value: formatMoney(invoice.amount) },
    { label: 'Paid', value: formatMoney(invoice.paidAmount) },
    { label: 'Return credit', value: formatMoney(invoice.returnedAmount) },
    { label: 'Open amount', value: formatMoney(invoice.openAmount) },
  ];
}

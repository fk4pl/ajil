import { Invoice, type InvoiceData } from '../../invoicing/domain/invoice';

/**
 * Whole days the oldest still-open invoice is past its due date; 0 if none is
 * overdue. The open-amount rule itself lives in the Invoice domain class.
 */
export function oldestOverdueDays(invoices: InvoiceData[], today: Date): number {
  return Math.max(0, ...invoices.map((data) => Invoice.from(data).overdueDays(today)));
}

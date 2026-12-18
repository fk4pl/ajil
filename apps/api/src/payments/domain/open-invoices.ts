import { Invoice, type InvoiceData } from '../../invoicing/domain/invoice';
import type { AllocationPlan, OpenInvoice } from './payment-allocation-strategy';

/**
 * Invoices with their current open amount (derived, see Invoice), as input
 * for a PaymentAllocationStrategy. Used for payments, advances and return credit.
 */
export function toOpenInvoices(records: readonly InvoiceData[]): OpenInvoice[] {
  return records.map((record) => ({
    invoiceId: record.id,
    number: record.number,
    issueDate: record.issueDate,
    dueDate: record.dueDate,
    openAmount: Invoice.from(record).openAmount,
  }));
}

/** The open invoices after a plan was applied, for the next credit to allocate. */
export function afterPlan(open: readonly OpenInvoice[], plan: AllocationPlan): OpenInvoice[] {
  return open.map((invoice) => {
    const paid = plan.allocations.find((a) => a.invoiceId === invoice.invoiceId);
    return paid ? { ...invoice, openAmount: invoice.openAmount.subtract(paid.amount) } : invoice;
  });
}

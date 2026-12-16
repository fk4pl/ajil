import { Invoice, type InvoiceStatus } from './domain/invoice';
import type { InvoiceForDisplay } from './repositories/invoice.repository';

/** What the API returns for an invoice. Amounts are integer kuruş; status is derived. */
export interface InvoiceView {
  id: string;
  number: string;
  orderId: string;
  workshopId: string;
  workshopName: string;
  issueDate: Date;
  dueDate: Date;
  amount: number;
  paidAmount: number;
  returnedAmount: number;
  openAmount: number;
  status: InvoiceStatus;
  overdueDays: number;
  lines: {
    id: string;
    productId: string;
    sku: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }[];
}

export function toInvoiceView(record: InvoiceForDisplay, now: Date): InvoiceView {
  const invoice = Invoice.from(record);
  return {
    id: record.id,
    number: record.number,
    orderId: record.orderId,
    workshopId: record.workshopId,
    workshopName: record.workshop.name,
    issueDate: record.issueDate,
    dueDate: record.dueDate,
    amount: record.amount,
    paidAmount: invoice.paidAmount.toKurus(),
    returnedAmount: invoice.returnedAmount.toKurus(),
    openAmount: invoice.openAmount.toKurus(),
    status: invoice.status(now),
    overdueDays: invoice.overdueDays(now),
    lines: record.lines.map((line) => ({
      id: line.id,
      productId: line.productId,
      sku: line.product.sku,
      name: line.product.name,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      lineTotal: line.lineTotal,
    })),
  };
}

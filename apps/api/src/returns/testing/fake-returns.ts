// In-memory ReturnRepository for unit tests (Repository pattern: the services
// never know whether they talk to PostgreSQL or to this fake).
import { ReturnStatus } from '@prisma/client';
import type { InvoiceForDisplay } from '../../invoicing/repositories/invoice.repository';
import { DomainError } from '../../shared/domain/domain-error';
import type { ProductReturn } from '../domain/product-return';
import type {
  NewCreditAllocation,
  ReturnFilter,
  ReturnForDisplay,
  ReturnRepository,
  ReturnWithCredit,
} from '../repositories/return.repository';

/** An invoice row as the invoice repository returns it, with simple lines. */
export function invoiceForDisplay(
  id: string,
  workshopId: string,
  lines: { id: string; quantity: number; unitPrice: number }[],
  extra: Partial<InvoiceForDisplay> = {},
): InvoiceForDisplay {
  const amount = lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
  return {
    id,
    number: `INV-${id}`,
    orderId: `o-${id}`,
    workshopId,
    issueDate: new Date('2026-11-01'),
    dueDate: new Date('2026-12-01'),
    amount,
    createdById: 's1',
    createdAt: new Date('2026-11-01'),
    workshop: { name: 'Garage' },
    allocations: [],
    returnCredits: [],
    lines: lines.map((l) => ({
      id: l.id,
      invoiceId: id,
      productId: `p-${l.id}`,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      lineTotal: l.quantity * l.unitPrice,
      product: { sku: `SKU-${l.id}`, name: `Part ${l.id}` },
    })),
    ...extra,
  };
}

export class FakeReturns implements ReturnRepository {
  rows: ReturnForDisplay[] = [];

  constructor(private readonly invoices: InvoiceForDisplay[]) {}

  async findById(id: string) {
    return this.rows.find((r) => r.id === id) ?? null;
  }

  async findMany(filter: ReturnFilter) {
    return this.rows.filter(
      (r) =>
        (!filter.workshopId || r.workshopId === filter.workshopId) &&
        (!filter.status || r.status === filter.status),
    );
  }

  async findReceivedByWorkshop(workshopId: string): Promise<ReturnWithCredit[]> {
    return this.rows.filter(
      (r) => r.workshopId === workshopId && r.status === ReturnStatus.RECEIVED,
    );
  }

  async returnedQuantities(invoiceId: string) {
    const result = new Map<string, number>();
    for (const r of this.rows) {
      if (r.invoiceId !== invoiceId || r.status === ReturnStatus.REJECTED) continue;
      for (const line of r.lines) {
        result.set(line.invoiceLineId, (result.get(line.invoiceLineId) ?? 0) + line.quantity);
      }
    }
    return result;
  }

  async create(ret: ProductReturn) {
    const invoice = this.invoice(ret.invoiceId);
    this.rows.push({
      id: ret.id,
      invoiceId: ret.invoiceId,
      workshopId: ret.workshopId,
      status: ret.status,
      reason: ret.reason,
      requestedById: ret.requestedById,
      createdAt: ret.createdAt,
      decidedById: null,
      decidedAt: null,
      rejectionReason: null,
      receivedById: null,
      receivedAt: null,
      invoice: { number: invoice.number },
      workshop: { name: 'Garage' },
      allocations: [],
      lines: ret.lines.map((line, i) => ({
        id: `${ret.id}-l${i}`,
        returnId: ret.id,
        invoiceLineId: line.invoiceLineId,
        quantity: line.quantity,
        amount: line.amount.toKurus(),
        invoiceLine: {
          product: invoice.lines.find((l) => l.id === line.invoiceLineId)!.product,
        },
      })),
    });
  }

  async save(ret: ProductReturn, previousStatus: ReturnStatus) {
    const row = this.rows.find((r) => r.id === ret.id);
    if (!row || row.status !== previousStatus) {
      throw new DomainError('CONCURRENT_UPDATE', 'Changed by someone else.', 409);
    }
    Object.assign(row, {
      status: ret.status,
      decidedById: ret.decidedById,
      decidedAt: ret.decidedAt,
      rejectionReason: ret.rejectionReason,
      receivedById: ret.receivedById,
      receivedAt: ret.receivedAt,
    });
  }

  async addCreditAllocations(returnId: string, allocations: readonly NewCreditAllocation[]) {
    const row = this.rows.find((r) => r.id === returnId)!;
    for (const a of allocations) {
      row.allocations.push({
        id: `${returnId}-a${row.allocations.length}`,
        returnId,
        invoiceId: a.invoiceId,
        amount: a.amount.toKurus(),
        createdAt: new Date(),
        invoice: { number: this.invoice(a.invoiceId).number },
      });
      // Keep the invoice rows in step, as the database would.
      this.invoice(a.invoiceId).returnCredits.push({
        id: `${returnId}-c${row.allocations.length}`,
        returnId,
        invoiceId: a.invoiceId,
        amount: a.amount.toKurus(),
        createdAt: new Date(),
      });
    }
  }

  private invoice(id: string): InvoiceForDisplay {
    const invoice = this.invoices.find((i) => i.id === id);
    if (!invoice) throw new Error(`Unknown invoice in fake: ${id}`);
    return invoice;
  }
}

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import { InvoiceRepository, InvoiceWithDetails } from './invoice.repository';

/** Relations needed to derive an invoice's open amount and status. */
const DETAILS = {
  lines: true,
  allocations: true,
  returns: { include: { lines: true } },
} as const;

/**
 * Added in Phase 1 because the credit check needs overdue invoices.
 * Phase 2 (invoicing owner) builds the rest of the module on top of it.
 */
@Injectable()
export class PrismaInvoiceRepository implements InvoiceRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string, tx?: TransactionClient): Promise<InvoiceWithDetails | null> {
    return (tx ?? this.prisma).invoice.findUnique({ where: { id }, include: DETAILS });
  }

  findByWorkshop(workshopId: string, tx?: TransactionClient): Promise<InvoiceWithDetails[]> {
    return (tx ?? this.prisma).invoice.findMany({
      where: { workshopId },
      include: DETAILS,
      orderBy: { dueDate: 'asc' },
    });
  }
}

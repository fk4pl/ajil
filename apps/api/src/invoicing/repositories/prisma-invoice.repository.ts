import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import {
  InvoiceFilter,
  InvoiceForDisplay,
  InvoiceRepository,
  InvoiceWithDetails,
  NewInvoice,
} from './invoice.repository';

/** Relations needed to derive an invoice's open amount and status. */
const DETAILS = {
  lines: true,
  allocations: true,
  returns: { include: { lines: true } },
} as const;

/** DETAILS plus the names shown on screen. */
const DISPLAY = {
  ...DETAILS,
  lines: { include: { product: { select: { sku: true, name: true } } } },
  workshop: { select: { name: true } },
} as const;

@Injectable()
export class PrismaInvoiceRepository implements InvoiceRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string, tx?: TransactionClient): Promise<InvoiceForDisplay | null> {
    return (tx ?? this.prisma).invoice.findUnique({ where: { id }, include: DISPLAY });
  }

  findByWorkshop(workshopId: string, tx?: TransactionClient): Promise<InvoiceWithDetails[]> {
    return (tx ?? this.prisma).invoice.findMany({
      where: { workshopId },
      include: DETAILS,
      orderBy: { dueDate: 'asc' },
    });
  }

  findMany(filter: InvoiceFilter): Promise<InvoiceForDisplay[]> {
    return this.prisma.invoice.findMany({
      where: { workshopId: filter.workshopId },
      include: DISPLAY,
      orderBy: [{ issueDate: 'desc' }, { number: 'desc' }],
    });
  }

  async findLatestNumber(tx?: TransactionClient): Promise<string | null> {
    const latest = await (tx ?? this.prisma).invoice.findFirst({
      orderBy: { number: 'desc' },
      select: { number: true },
    });
    return latest?.number ?? null;
  }

  async create(invoice: NewInvoice, tx?: TransactionClient): Promise<{ id: string }> {
    try {
      return await (tx ?? this.prisma).invoice.create({
        data: {
          number: invoice.number,
          orderId: invoice.orderId,
          workshopId: invoice.workshopId,
          issueDate: invoice.issueDate,
          dueDate: invoice.dueDate,
          amount: invoice.amount.toKurus(),
          createdById: invoice.createdById,
          lines: {
            create: invoice.lines.map((line) => ({
              productId: line.productId,
              quantity: line.quantity,
              unitPrice: line.unitPrice.toKurus(),
              lineTotal: line.lineTotal.toKurus(),
            })),
          },
        },
        select: { id: true },
      });
    } catch (error) {
      // Two deliveries recorded at the same moment can pick the same number;
      // the unique index stops the second one and the user simply retries.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new DomainError(
          'CONCURRENT_UPDATE',
          'Another invoice was issued at the same moment. Please try again.',
          409,
        );
      }
      throw error;
    }
  }
}

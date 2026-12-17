import { Injectable } from '@nestjs/common';
import { ReturnStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import type { ProductReturn } from '../domain/product-return';
import {
  NewCreditAllocation,
  ReturnFilter,
  ReturnForDisplay,
  ReturnRepository,
  ReturnWithCredit,
} from './return.repository';

const DISPLAY = {
  lines: {
    include: { invoiceLine: { select: { product: { select: { sku: true, name: true } } } } },
  },
  allocations: {
    include: { invoice: { select: { number: true } } },
    orderBy: { createdAt: 'asc' },
  },
  invoice: { select: { number: true } },
  workshop: { select: { name: true } },
} as const;

@Injectable()
export class PrismaReturnRepository implements ReturnRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string, tx?: TransactionClient): Promise<ReturnForDisplay | null> {
    return (tx ?? this.prisma).return.findUnique({ where: { id }, include: DISPLAY });
  }

  findMany(filter: ReturnFilter): Promise<ReturnForDisplay[]> {
    return this.prisma.return.findMany({
      where: { workshopId: filter.workshopId, status: filter.status },
      include: DISPLAY,
      orderBy: { createdAt: 'desc' },
    });
  }

  findReceivedByWorkshop(workshopId: string, tx?: TransactionClient): Promise<ReturnWithCredit[]> {
    return (tx ?? this.prisma).return.findMany({
      where: { workshopId, status: ReturnStatus.RECEIVED },
      include: { lines: true, allocations: true },
      orderBy: [{ receivedAt: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async returnedQuantities(
    invoiceId: string,
    tx?: TransactionClient,
  ): Promise<Map<string, number>> {
    const sums = await (tx ?? this.prisma).returnLine.groupBy({
      by: ['invoiceLineId'],
      where: { return: { invoiceId, status: { not: ReturnStatus.REJECTED } } },
      _sum: { quantity: true },
    });
    return new Map(sums.map((row) => [row.invoiceLineId, row._sum.quantity ?? 0]));
  }

  async create(ret: ProductReturn, tx?: TransactionClient): Promise<void> {
    await (tx ?? this.prisma).return.create({
      data: {
        id: ret.id,
        invoiceId: ret.invoiceId,
        workshopId: ret.workshopId,
        status: ret.status,
        reason: ret.reason,
        requestedById: ret.requestedById,
        createdAt: ret.createdAt,
        lines: {
          create: ret.lines.map((line) => ({
            invoiceLineId: line.invoiceLineId,
            quantity: line.quantity,
            amount: line.amount.toKurus(),
          })),
        },
      },
    });
  }

  async save(
    ret: ProductReturn,
    previousStatus: ReturnStatus,
    tx?: TransactionClient,
  ): Promise<void> {
    const result = await (tx ?? this.prisma).return.updateMany({
      where: { id: ret.id, status: previousStatus },
      data: {
        status: ret.status,
        decidedById: ret.decidedById,
        decidedAt: ret.decidedAt,
        rejectionReason: ret.rejectionReason,
        receivedById: ret.receivedById,
        receivedAt: ret.receivedAt,
      },
    });
    if (result.count === 0) {
      throw new DomainError(
        'CONCURRENT_UPDATE',
        'The return was changed by someone else. Reload and try again.',
        409,
      );
    }
  }

  async addCreditAllocations(
    returnId: string,
    allocations: readonly NewCreditAllocation[],
    tx?: TransactionClient,
  ): Promise<void> {
    if (allocations.length === 0) return;
    await (tx ?? this.prisma).returnCreditAllocation.createMany({
      data: allocations.map((a) => ({
        returnId,
        invoiceId: a.invoiceId,
        amount: a.amount.toKurus(),
      })),
    });
  }
}

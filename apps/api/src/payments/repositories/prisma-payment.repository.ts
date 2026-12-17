import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import {
  NewAllocation,
  NewPayment,
  PaymentFilter,
  PaymentForDisplay,
  PaymentRepository,
  PaymentWithAllocations,
} from './payment.repository';

const DISPLAY = {
  workshop: { select: { name: true } },
  allocations: {
    include: { invoice: { select: { number: true } } },
    orderBy: { createdAt: 'asc' },
  },
} as const;

@Injectable()
export class PrismaPaymentRepository implements PaymentRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string, tx?: TransactionClient): Promise<PaymentForDisplay | null> {
    return (tx ?? this.prisma).payment.findUnique({ where: { id }, include: DISPLAY });
  }

  findMany(filter: PaymentFilter): Promise<PaymentForDisplay[]> {
    return this.prisma.payment.findMany({
      where: { workshopId: filter.workshopId },
      include: DISPLAY,
      orderBy: [{ receivedAt: 'desc' }, { createdAt: 'desc' }],
    });
  }

  findByWorkshop(workshopId: string, tx?: TransactionClient): Promise<PaymentWithAllocations[]> {
    return (tx ?? this.prisma).payment.findMany({
      where: { workshopId },
      include: { allocations: true },
      orderBy: [{ receivedAt: 'asc' }, { createdAt: 'asc' }],
    });
  }

  create(payment: NewPayment, tx?: TransactionClient): Promise<{ id: string }> {
    return (tx ?? this.prisma).payment.create({
      data: {
        workshopId: payment.workshopId,
        amount: payment.amount.toKurus(),
        method: payment.method,
        reference: payment.reference,
        receivedAt: payment.receivedAt,
        recordedById: payment.recordedById,
        allocations: { create: payment.allocations.map(toRow) },
      },
      select: { id: true },
    });
  }

  async addAllocations(
    paymentId: string,
    allocations: readonly NewAllocation[],
    tx?: TransactionClient,
  ): Promise<void> {
    if (allocations.length === 0) return;
    await (tx ?? this.prisma).paymentAllocation.createMany({
      data: allocations.map((allocation) => ({ paymentId, ...toRow(allocation) })),
    });
  }
}

function toRow(allocation: NewAllocation) {
  return { invoiceId: allocation.invoiceId, amount: allocation.amount.toKurus() };
}

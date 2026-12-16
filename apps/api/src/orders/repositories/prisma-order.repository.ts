import { Injectable } from '@nestjs/common';
import { OrderStatus, type Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import type { Order } from '../domain/order';
import { OrderDetails, OrderFilter, OrderRepository } from './order.repository';

const DETAILS = {
  lines: { include: { product: { select: { sku: true, name: true } } } },
  workshop: { select: { name: true } },
} as const;

@Injectable()
export class PrismaOrderRepository implements OrderRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string, tx?: TransactionClient): Promise<OrderDetails | null> {
    return (tx ?? this.prisma).order.findUnique({ where: { id }, include: DETAILS });
  }

  findMany(filter: OrderFilter): Promise<OrderDetails[]> {
    return this.prisma.order.findMany({
      where: { workshopId: filter.workshopId, status: filter.status },
      include: DETAILS,
      orderBy: { createdAt: 'desc' },
    });
  }

  async sumApprovedNotDelivered(workshopId: string, tx?: TransactionClient): Promise<number> {
    const result = await (tx ?? this.prisma).order.aggregate({
      where: { workshopId, status: OrderStatus.APPROVED },
      _sum: { totalAmount: true },
    });
    return result._sum.totalAmount ?? 0;
  }

  async create(order: Order, tx?: TransactionClient): Promise<void> {
    await (tx ?? this.prisma).order.create({
      data: {
        id: order.id,
        workshopId: order.workshopId,
        status: order.status,
        totalAmount: order.totalAmount.toKurus(),
        createdById: order.createdById,
        createdAt: order.createdAt,
        lines: {
          create: order.lines.map((line) => ({
            productId: line.productId,
            quantity: line.quantity,
            unitPrice: line.unitPrice.toKurus(),
            lineTotal: line.lineTotal.toKurus(),
          })),
        },
      },
    });
  }

  async save(order: Order, previousStatus: OrderStatus, tx?: TransactionClient): Promise<void> {
    const decision = order.decision;
    const result = await (tx ?? this.prisma).order.updateMany({
      where: { id: order.id, status: previousStatus },
      data: {
        status: order.status,
        decidedById: decision?.decidedById ?? null,
        decidedAt: decision?.decidedAt ?? null,
        creditCheckSnapshot:
          (decision?.snapshot as Prisma.InputJsonObject | undefined) ?? undefined,
        policyVersion: decision?.policyVersion ?? null,
        rejectionReason: order.rejectionReason,
        cancelledAt: order.cancelledAt,
      },
    });
    if (result.count === 0) {
      throw new DomainError(
        'CONCURRENT_UPDATE',
        'The order was changed by someone else. Reload and try again.',
        409,
      );
    }
  }
}

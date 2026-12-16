import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import { DeliveryRepository, NewDelivery } from './delivery.repository';

@Injectable()
export class PrismaDeliveryRepository implements DeliveryRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(delivery: NewDelivery, tx?: TransactionClient): Promise<{ id: string }> {
    return (tx ?? this.prisma).delivery.create({ data: delivery, select: { id: true } });
  }
}

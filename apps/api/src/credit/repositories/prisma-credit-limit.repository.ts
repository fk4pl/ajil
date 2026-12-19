import { Injectable } from '@nestjs/common';
import type { CreditLimitChange } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import {
  CreditLimitChangeWithUser,
  CreditLimitRepository,
  NewCreditLimitChange,
} from './credit-limit.repository';

@Injectable()
export class PrismaCreditLimitRepository implements CreditLimitRepository {
  constructor(private readonly prisma: PrismaService) {}

  async changeLimit(
    change: NewCreditLimitChange,
    tx: TransactionClient,
  ): Promise<CreditLimitChange> {
    await tx.creditAccount.update({
      where: { workshopId: change.workshopId },
      data: { creditLimit: change.newLimit, paymentTermDays: change.newPaymentTermDays },
    });
    return tx.creditLimitChange.create({ data: change });
  }

  findHistory(workshopId: string): Promise<CreditLimitChangeWithUser[]> {
    return this.prisma.creditLimitChange.findMany({
      where: { workshopId },
      include: { changedBy: { select: { name: true } } },
      orderBy: { changedAt: 'desc' },
    });
  }
}

import { Injectable } from '@nestjs/common';
import type { CreditLimitChange } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import { CreditAccountRepository, CreditAccountWithWorkshop } from './credit-account.repository';

const WITH_WORKSHOP = { workshop: { select: { name: true, status: true } } } as const;

@Injectable()
export class PrismaCreditAccountRepository implements CreditAccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByWorkshopId(
    workshopId: string,
    tx?: TransactionClient,
  ): Promise<CreditAccountWithWorkshop | null> {
    return (tx ?? this.prisma).creditAccount.findUnique({
      where: { workshopId },
      include: WITH_WORKSHOP,
    });
  }

  /**
   * Prisma has no "FOR UPDATE" option, so the row lock is taken with a
   * parameterized raw query (the ${workshopId} value is sent as a parameter,
   * never pasted into the SQL text). The lock is held until the transaction ends.
   */
  async lockByWorkshopId(
    workshopId: string,
    tx: TransactionClient,
  ): Promise<CreditAccountWithWorkshop | null> {
    await tx.$queryRaw`SELECT id FROM "CreditAccount" WHERE "workshopId" = ${workshopId} FOR UPDATE`;
    return this.findByWorkshopId(workshopId, tx);
  }

  findLimitHistory(workshopId: string): Promise<CreditLimitChange[]> {
    return this.prisma.creditLimitChange.findMany({
      where: { workshopId },
      orderBy: { changedAt: 'desc' },
    });
  }
}

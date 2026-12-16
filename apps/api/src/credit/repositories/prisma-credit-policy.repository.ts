import { Injectable } from '@nestjs/common';
import type { CreditPolicy } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import { CreditPolicyRepository } from './credit-policy.repository';

@Injectable()
export class PrismaCreditPolicyRepository implements CreditPolicyRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Highest version that is already in force. */
  findActive(at: Date, tx?: TransactionClient): Promise<CreditPolicy | null> {
    return (tx ?? this.prisma).creditPolicy.findFirst({
      where: { effectiveFrom: { lte: at } },
      orderBy: { version: 'desc' },
    });
  }

  findAll(): Promise<CreditPolicy[]> {
    return this.prisma.creditPolicy.findMany({ orderBy: { version: 'desc' } });
  }
}

import { Injectable } from '@nestjs/common';
import { Prisma, type CreditPolicy } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import {
  CreditPolicyRepository,
  CreditPolicyWithCreator,
  NewCreditPolicy,
} from './credit-policy.repository';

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

  findAll(): Promise<CreditPolicyWithCreator[]> {
    return this.prisma.creditPolicy.findMany({
      include: { createdBy: { select: { name: true } } },
      orderBy: { version: 'desc' },
    });
  }

  findLatest(tx?: TransactionClient): Promise<CreditPolicy | null> {
    return (tx ?? this.prisma).creditPolicy.findFirst({ orderBy: { version: 'desc' } });
  }

  async create(policy: NewCreditPolicy, tx?: TransactionClient): Promise<CreditPolicy> {
    try {
      return await (tx ?? this.prisma).creditPolicy.create({ data: policy });
    } catch (error) {
      // Two admins saving at the same moment pick the same version number;
      // the unique index stops the second one.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new DomainError(
          'CONCURRENT_UPDATE',
          'Another policy version was saved at the same moment. Please try again.',
          409,
        );
      }
      throw error;
    }
  }
}

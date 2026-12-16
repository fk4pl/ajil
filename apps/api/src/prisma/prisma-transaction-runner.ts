import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { TransactionClient, TransactionRunner } from '../shared/persistence/transaction-runner';

@Injectable()
export class PrismaTransactionRunner implements TransactionRunner {
  constructor(private readonly prisma: PrismaService) {}

  run<T>(work: (tx: TransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) => work(tx));
  }
}

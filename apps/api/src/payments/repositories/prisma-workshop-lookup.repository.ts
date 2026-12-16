import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import { WorkshopLookup, WorkshopSummary } from './workshop-lookup.repository';

const SUMMARY = { id: true, name: true } as const;

@Injectable()
export class PrismaWorkshopLookup implements WorkshopLookup {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<WorkshopSummary[]> {
    return this.prisma.workshop.findMany({ select: SUMMARY, orderBy: { name: 'asc' } });
  }

  findById(id: string, tx?: TransactionClient): Promise<WorkshopSummary | null> {
    return (tx ?? this.prisma).workshop.findUnique({ where: { id }, select: SUMMARY });
  }
}

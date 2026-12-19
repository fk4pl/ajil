import { Injectable } from '@nestjs/common';
import type { LedgerEntry } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import type { LedgerEntryDraft } from '../domain/ledger-entry-draft';
import { LedgerEntryRepository } from './ledger-entry.repository';

/**
 * Ledger entries in PostgreSQL. Only appends and reads: a database trigger
 * refuses UPDATE and DELETE. The credit check reads the balance from here.
 */
@Injectable()
export class PrismaLedgerEntryRepository implements LedgerEntryRepository {
  constructor(private readonly prisma: PrismaService) {}

  append(entry: LedgerEntryDraft, tx?: TransactionClient): Promise<LedgerEntry> {
    return (tx ?? this.prisma).ledgerEntry.create({
      data: { ...entry, amount: entry.amount.toKurus() }, // stored as signed kuruş
    });
  }

  /** Balance = SUM(amount); debits are positive, credits negative. */
  async balanceOf(workshopId: string, tx?: TransactionClient): Promise<number> {
    const result = await (tx ?? this.prisma).ledgerEntry.aggregate({
      where: { workshopId },
      _sum: { amount: true },
    });
    return result._sum.amount ?? 0;
  }

  findByWorkshop(workshopId: string): Promise<LedgerEntry[]> {
    return this.prisma.ledgerEntry.findMany({
      where: { workshopId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }
}

import { Module } from '@nestjs/common';
import { LedgerEntryFactory } from './domain/ledger-entry-factory';
import { LedgerController } from './ledger.controller';
import { LEDGER_ENTRY_REPOSITORY } from './repositories/ledger-entry.repository';
import { PrismaLedgerEntryRepository } from './repositories/prisma-ledger-entry.repository';

/**
 * Phase 2: the append-only ledger. The factory and repository are exported so
 * that invoicing, payments and returns create entries in the same way.
 */
@Module({
  controllers: [LedgerController],
  providers: [
    LedgerEntryFactory,
    { provide: LEDGER_ENTRY_REPOSITORY, useClass: PrismaLedgerEntryRepository },
  ],
  exports: [LedgerEntryFactory, LEDGER_ENTRY_REPOSITORY],
})
export class LedgerModule {}

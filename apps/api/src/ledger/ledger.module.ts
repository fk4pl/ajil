import { Module } from '@nestjs/common';
import { LedgerController } from './ledger.controller';
import { LEDGER_ENTRY_REPOSITORY } from './repositories/ledger-entry.repository';
import { PrismaLedgerEntryRepository } from './repositories/prisma-ledger-entry.repository';

/** Phase 2: delivery, invoicing and ledger. The repository is exported for the credit check. */
@Module({
  controllers: [LedgerController],
  providers: [{ provide: LEDGER_ENTRY_REPOSITORY, useClass: PrismaLedgerEntryRepository }],
  exports: [LEDGER_ENTRY_REPOSITORY],
})
export class LedgerModule {}

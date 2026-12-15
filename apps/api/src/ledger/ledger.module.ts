import { Module } from '@nestjs/common';
import { LedgerController } from './ledger.controller';

/** Phase 2: delivery, invoicing and ledger. Register repositories here with their injection tokens. */
@Module({
  controllers: [LedgerController],
  providers: [],
})
export class LedgerModule {}

import { Module } from '@nestjs/common';
import { InvoicingController } from './invoicing.controller';

/** Phase 2: delivery, invoicing and ledger. Register repositories here with their injection tokens. */
@Module({
  controllers: [InvoicingController],
  providers: [],
})
export class InvoicingModule {}

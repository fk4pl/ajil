import { Module } from '@nestjs/common';
import { InvoicingController } from './invoicing.controller';
import { INVOICE_REPOSITORY } from './repositories/invoice.repository';
import { PrismaInvoiceRepository } from './repositories/prisma-invoice.repository';

/** Phase 2: delivery, invoicing and ledger. The repository is exported for the credit check. */
@Module({
  controllers: [InvoicingController],
  providers: [{ provide: INVOICE_REPOSITORY, useClass: PrismaInvoiceRepository }],
  exports: [INVOICE_REPOSITORY],
})
export class InvoicingModule {}

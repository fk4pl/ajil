import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { InvoicingController } from './invoicing.controller';
import { InvoicingService } from './invoicing.service';
import { DELIVERY_REPOSITORY } from './repositories/delivery.repository';
import { INVOICE_REPOSITORY } from './repositories/invoice.repository';
import { PrismaDeliveryRepository } from './repositories/prisma-delivery.repository';
import { PrismaInvoiceRepository } from './repositories/prisma-invoice.repository';

/**
 * Phase 2: deliveries and invoices. InvoicingService is exported for the
 * orders module (recording a delivery); the repository for the credit check.
 */
@Module({
  imports: [LedgerModule],
  controllers: [InvoicingController],
  providers: [
    InvoicingService,
    { provide: INVOICE_REPOSITORY, useClass: PrismaInvoiceRepository },
    { provide: DELIVERY_REPOSITORY, useClass: PrismaDeliveryRepository },
  ],
  exports: [InvoicingService, INVOICE_REPOSITORY],
})
export class InvoicingModule {}

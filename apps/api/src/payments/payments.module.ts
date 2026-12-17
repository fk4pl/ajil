import { Module } from '@nestjs/common';
import { CreditModule } from '../credit/credit.module';
import { InvoicingModule } from '../invoicing/invoicing.module';
import { LedgerModule } from '../ledger/ledger.module';
import { FifoAllocationStrategy } from './domain/fifo-allocation.strategy';
import { PAYMENT_ALLOCATION_STRATEGY } from './domain/payment-allocation-strategy';
import { PaymentService } from './payment.service';
import { PaymentsController } from './payments.controller';
import { PAYMENT_REPOSITORY } from './repositories/payment.repository';
import { PrismaPaymentRepository } from './repositories/prisma-payment.repository';
import { PrismaWorkshopLookup } from './repositories/prisma-workshop-lookup.repository';
import { WORKSHOP_LOOKUP } from './repositories/workshop-lookup.repository';

/**
 * Phase 3: payments. To allocate payments differently (e.g. to a chosen
 * invoice first), write another PaymentAllocationStrategy and change the one
 * line below; PaymentService does not change (Open/Closed).
 * PaymentService is exported for the orders module (advances on delivery);
 * the allocation strategy for the returns module, so return credit is
 * allocated by the same rule as payments.
 */
@Module({
  imports: [LedgerModule, InvoicingModule, CreditModule],
  controllers: [PaymentsController],
  providers: [
    PaymentService,
    { provide: PAYMENT_ALLOCATION_STRATEGY, useClass: FifoAllocationStrategy },
    { provide: PAYMENT_REPOSITORY, useClass: PrismaPaymentRepository },
    { provide: WORKSHOP_LOOKUP, useClass: PrismaWorkshopLookup },
  ],
  exports: [PaymentService, PAYMENT_ALLOCATION_STRATEGY],
})
export class PaymentsModule {}

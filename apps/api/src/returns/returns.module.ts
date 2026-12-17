import { Module } from '@nestjs/common';
import { CreditModule } from '../credit/credit.module';
import { InvoicingModule } from '../invoicing/invoicing.module';
import { LedgerModule } from '../ledger/ledger.module';
import { PaymentsModule } from '../payments/payments.module';
import { PrismaReturnRepository } from './repositories/prisma-return.repository';
import { RETURN_REPOSITORY } from './repositories/return.repository';
import { ReturnCreditService } from './return-credit.service';
import { ReturnService } from './return.service';
import { ReturnsController } from './returns.controller';

/**
 * Phase 4: returns (request, approval, receipt and return credit).
 * PaymentsModule is imported only for the allocation strategy, so return
 * credit is spread over invoices by the same rule as payments.
 * ReturnCreditService is exported for the orders module (credit on delivery).
 */
@Module({
  imports: [InvoicingModule, CreditModule, LedgerModule, PaymentsModule],
  controllers: [ReturnsController],
  providers: [
    ReturnService,
    ReturnCreditService,
    { provide: RETURN_REPOSITORY, useClass: PrismaReturnRepository },
  ],
  exports: [ReturnCreditService],
})
export class ReturnsModule {}

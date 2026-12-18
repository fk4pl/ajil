import { Module } from '@nestjs/common';
import { CreditModule } from '../credit/credit.module';
import { InvoicingModule } from '../invoicing/invoicing.module';
import { LedgerModule } from '../ledger/ledger.module';
import { OrdersModule } from '../orders/orders.module';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

/**
 * Phase 5: dashboard and the credit account overview. Read-only; it combines
 * the repositories of other modules and owns no table. It lives here, not in
 * the credit module, because exposure needs the orders module, and orders
 * already imports credit (credit -> orders would be an import cycle).
 */
@Module({
  imports: [CreditModule, LedgerModule, OrdersModule, InvoicingModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}

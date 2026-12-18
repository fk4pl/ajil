import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { CreditModule } from '../credit/credit.module';
import { InvoicingModule } from '../invoicing/invoicing.module';
import { PaymentsModule } from '../payments/payments.module';
import { ReturnsModule } from '../returns/returns.module';
import { OrderService } from './order.service';
import { OrdersController } from './orders.controller';
import { ORDER_REPOSITORY } from './repositories/order.repository';
import { PrismaOrderRepository } from './repositories/prisma-order.repository';

/**
 * Phase 1: orders. Uses the product repository (catalog), the credit check
 * (credit) and, for deliveries (Phase 2), the invoicing service and the
 * payment service (Phase 3: a workshop's advance is applied to the new invoice)
 * and the return credit service (Phase 4: unused return credit, likewise).
 * No import cycle: neither payments nor returns imports orders.
 */
@Module({
  imports: [CatalogModule, CreditModule, InvoicingModule, PaymentsModule, ReturnsModule],
  controllers: [OrdersController],
  providers: [OrderService, { provide: ORDER_REPOSITORY, useClass: PrismaOrderRepository }],
  exports: [ORDER_REPOSITORY],
})
export class OrdersModule {}

import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { CreditModule } from '../credit/credit.module';
import { OrderService } from './order.service';
import { OrdersController } from './orders.controller';
import { ORDER_REPOSITORY } from './repositories/order.repository';
import { PrismaOrderRepository } from './repositories/prisma-order.repository';

/** Phase 1: orders. Uses the product repository (catalog) and the credit check (credit). */
@Module({
  imports: [CatalogModule, CreditModule],
  controllers: [OrdersController],
  providers: [OrderService, { provide: ORDER_REPOSITORY, useClass: PrismaOrderRepository }],
  exports: [ORDER_REPOSITORY],
})
export class OrdersModule {}

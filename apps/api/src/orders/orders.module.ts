import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';

/** Phase 1: catalogue and orders. Register repositories here with their injection tokens. */
@Module({
  controllers: [OrdersController],
  providers: [],
})
export class OrdersModule {}

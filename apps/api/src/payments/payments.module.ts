import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';

/** Phase 3: payments. Register repositories here with their injection tokens. */
@Module({
  controllers: [PaymentsController],
  providers: [],
})
export class PaymentsModule {}

import { Module } from '@nestjs/common';
import { CreditController } from './credit.controller';

/** Phase 1 (credit rules) and Phase 5 (policy and limit history). Register repositories here with their injection tokens. */
@Module({
  controllers: [CreditController],
  providers: [],
})
export class CreditModule {}

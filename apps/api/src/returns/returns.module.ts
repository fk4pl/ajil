import { Module } from '@nestjs/common';
import { ReturnsController } from './returns.controller';

/** Phase 4: returns. Register repositories here with their injection tokens. */
@Module({
  controllers: [ReturnsController],
  providers: [],
})
export class ReturnsModule {}

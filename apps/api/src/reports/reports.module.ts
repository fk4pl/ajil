import { Module } from '@nestjs/common';
import { ReportsController } from './reports.controller';

/** Phase 5: dashboard and reports. Register repositories here with their injection tokens. */
@Module({
  controllers: [ReportsController],
  providers: [],
})
export class ReportsModule {}

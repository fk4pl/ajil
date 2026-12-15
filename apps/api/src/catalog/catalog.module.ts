import { Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';

/** Phase 1: catalogue and orders. Register repositories here with their injection tokens. */
@Module({
  controllers: [CatalogController],
  providers: [],
})
export class CatalogModule {}

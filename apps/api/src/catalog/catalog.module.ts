import { Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { PrismaProductRepository } from './repositories/prisma-product.repository';
import { PRODUCT_REPOSITORY } from './repositories/product.repository';

/** Phase 1: product catalogue. Exports the product repository for the orders module. */
@Module({
  controllers: [CatalogController],
  providers: [CatalogService, { provide: PRODUCT_REPOSITORY, useClass: PrismaProductRepository }],
  exports: [PRODUCT_REPOSITORY],
})
export class CatalogModule {}

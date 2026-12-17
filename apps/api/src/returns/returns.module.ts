import { Module } from '@nestjs/common';
import { CreditModule } from '../credit/credit.module';
import { InvoicingModule } from '../invoicing/invoicing.module';
import { PrismaReturnRepository } from './repositories/prisma-return.repository';
import { RETURN_REPOSITORY } from './repositories/return.repository';
import { ReturnService } from './return.service';
import { ReturnsController } from './returns.controller';

/** Phase 4: returns (request, approval, receipt and return credit). */
@Module({
  imports: [InvoicingModule, CreditModule],
  controllers: [ReturnsController],
  providers: [ReturnService, { provide: RETURN_REPOSITORY, useClass: PrismaReturnRepository }],
})
export class ReturnsModule {}

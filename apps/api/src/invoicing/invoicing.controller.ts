import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { InvoiceQueryDto } from './dto/invoice.dto';
import type { InvoiceView } from './invoice-view';
import { InvoicingService } from './invoicing.service';

/**
 * HTTP only. Open to every logged-in role; InvoicingService limits workshop
 * users to their own invoices. Invoices are created by recording a delivery
 * (POST /orders/:id/deliver), never directly.
 */
@Controller('invoices')
export class InvoicingController {
  constructor(private readonly invoicing: InvoicingService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: InvoiceQueryDto): Promise<InvoiceView[]> {
    return this.invoicing.list(user, query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<InvoiceView> {
    return this.invoicing.get(user, id);
  }
}

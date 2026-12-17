import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { PaymentQueryDto, RecordPaymentDto } from './dto/payment.dto';
import { PaymentService } from './payment.service';
import type { PaymentView } from './payment-view';
import type { WorkshopSummary } from './repositories/workshop-lookup.repository';

const SUPPLIER = [Role.SUPPLIER_ADMIN, Role.SUPPLIER_STAFF];

/**
 * HTTP only: validation (DTOs), roles (guards) and calling PaymentService.
 * Reading is open to every logged-in role; PaymentService limits workshop
 * users to their own payments. Only supplier users record payments.
 */
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentService) {}

  @Roles(...SUPPLIER)
  @Post()
  record(@CurrentUser() user: AuthUser, @Body() dto: RecordPaymentDto): Promise<PaymentView> {
    return this.payments.record(user, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: PaymentQueryDto): Promise<PaymentView[]> {
    return this.payments.list(user, query);
  }

  // Declared before ':id' so that "workshops" is not read as a payment id.
  @Roles(...SUPPLIER)
  @Get('workshops')
  workshops(): Promise<WorkshopSummary[]> {
    return this.payments.listWorkshops();
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<PaymentView> {
    return this.payments.get(user, id);
  }
}

import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { CreditPreview } from '../credit/credit-approval.service';
import type { CreditCheckSnapshot } from '../credit/domain/credit-check-result';
import { DeliverOrderDto, OrderQueryDto, PlaceOrderDto, RejectOrderDto } from './dto/order.dto';
import type { OrderView } from './order-view';
import { OrderService } from './order.service';

const SUPPLIER = [Role.SUPPLIER_ADMIN, Role.SUPPLIER_STAFF];

/** HTTP only: validation (DTOs), roles (guards) and calling OrderService. */
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrderService) {}

  // Declared before ':id' so that "credit-preview" is not read as an order id.
  @Roles(Role.WORKSHOP)
  @Get('credit-preview')
  creditPreview(@CurrentUser() user: AuthUser): Promise<CreditPreview> {
    return this.orders.creditPreview(user);
  }

  @Roles(Role.WORKSHOP)
  @Post()
  place(@CurrentUser() user: AuthUser, @Body() dto: PlaceOrderDto): Promise<OrderView> {
    return this.orders.place(user, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: OrderQueryDto): Promise<OrderView[]> {
    return this.orders.list(user, query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<OrderView> {
    return this.orders.get(user, id);
  }

  @Roles(...SUPPLIER)
  @Get(':id/credit-check')
  creditCheck(@Param('id', ParseUUIDPipe) id: string): Promise<CreditCheckSnapshot> {
    return this.orders.creditCheck(id);
  }

  @Roles(Role.WORKSHOP)
  @Post(':id/cancel')
  @HttpCode(200)
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OrderView> {
    return this.orders.cancel(user, id);
  }

  @Roles(...SUPPLIER)
  @Post(':id/approve')
  @HttpCode(200)
  approve(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OrderView> {
    return this.orders.approve(user, id);
  }

  @Roles(...SUPPLIER)
  @Post(':id/reject')
  @HttpCode(200)
  reject(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectOrderDto,
  ): Promise<OrderView> {
    return this.orders.reject(user, id, dto.reason);
  }

  /** Records the delivery; the invoice and its ledger entry are created automatically. */
  @Roles(...SUPPLIER)
  @Post(':id/deliver')
  @HttpCode(200)
  deliver(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeliverOrderDto,
  ): Promise<OrderView> {
    return this.orders.deliver(user, id, dto);
  }
}

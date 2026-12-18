import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RejectReturnDto, RequestReturnDto, ReturnQueryDto } from './dto/return.dto';
import { ReturnService } from './return.service';
import type { ReturnableLineView, ReturnView } from './return-view';

const SUPPLIER = [Role.SUPPLIER_ADMIN, Role.SUPPLIER_STAFF];

/**
 * HTTP only: validation (DTOs), roles (guards) and calling the services.
 * Reading is open to every logged-in role; ReturnService limits workshop
 * users to their own returns and invoices.
 */
@Controller('returns')
export class ReturnsController {
  constructor(private readonly returns: ReturnService) {}

  @Roles(Role.WORKSHOP)
  @Post()
  request(@CurrentUser() user: AuthUser, @Body() dto: RequestReturnDto): Promise<ReturnView> {
    return this.returns.request(user, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ReturnQueryDto): Promise<ReturnView[]> {
    return this.returns.list(user, query);
  }

  // Declared before ':id' so that "invoices" is not read as a return id.
  @Get('invoices/:invoiceId/returnable')
  returnable(
    @CurrentUser() user: AuthUser,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ): Promise<ReturnableLineView[]> {
    return this.returns.returnableLines(user, invoiceId);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<ReturnView> {
    return this.returns.get(user, id);
  }

  @Roles(...SUPPLIER)
  @Post(':id/approve')
  @HttpCode(200)
  approve(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReturnView> {
    return this.returns.approve(user, id);
  }

  @Roles(...SUPPLIER)
  @Post(':id/reject')
  @HttpCode(200)
  reject(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectReturnDto,
  ): Promise<ReturnView> {
    return this.returns.reject(user, id, dto.reason);
  }

  /** The parts arrived: credits the workshop (ledger entry and invoice allocations). */
  @Roles(...SUPPLIER)
  @Post(':id/receive')
  @HttpCode(200)
  receive(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReturnView> {
    return this.returns.receive(user, id);
  }
}

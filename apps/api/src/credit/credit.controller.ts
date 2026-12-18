import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CreditLimitService, type CreditLimitChangeView } from './credit-limit.service';
import { CreditPolicyService, type CreditPolicyView } from './credit-policy.service';
import { ChangeCreditLimitDto, CreatePolicyVersionDto } from './dto/credit.dto';

/**
 * HTTP only. Supplier users can read the policy versions and limit history;
 * only an admin can add a policy version or change a limit.
 */
@Roles(Role.SUPPLIER_ADMIN, Role.SUPPLIER_STAFF)
@Controller('credit')
export class CreditController {
  constructor(
    private readonly policies: CreditPolicyService,
    private readonly limits: CreditLimitService,
  ) {}

  @Get('policies')
  listPolicies(): Promise<CreditPolicyView[]> {
    return this.policies.list();
  }

  @Roles(Role.SUPPLIER_ADMIN)
  @Post('policies')
  createPolicyVersion(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreatePolicyVersionDto,
  ): Promise<CreditPolicyView> {
    return this.policies.createVersion(user, dto);
  }

  @Roles(Role.SUPPLIER_ADMIN)
  @Patch('accounts/:workshopId/limit')
  changeLimit(
    @CurrentUser() user: AuthUser,
    @Param('workshopId', ParseUUIDPipe) workshopId: string,
    @Body() dto: ChangeCreditLimitDto,
  ): Promise<CreditLimitChangeView> {
    return this.limits.changeLimit(user, workshopId, dto);
  }

  @Get('accounts/:workshopId/limit-history')
  limitHistory(
    @Param('workshopId', ParseUUIDPipe) workshopId: string,
  ): Promise<CreditLimitChangeView[]> {
    return this.limits.history(workshopId);
  }
}

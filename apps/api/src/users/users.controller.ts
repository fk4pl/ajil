import { Body, Controller, Get, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateStaffDto, CreateWorkshopDto } from './dto/user.dto';
import type { UserSummary } from './repositories/user-admin.repository';
import { UserManagementService, type CreatedWorkshopView } from './user-management.service';

/** HTTP only. Every endpoint is for the supplier admin. */
@Roles(Role.SUPPLIER_ADMIN)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UserManagementService) {}

  @Get()
  list(): Promise<UserSummary[]> {
    return this.users.list();
  }

  @Post('staff')
  createStaff(@CurrentUser() admin: AuthUser, @Body() dto: CreateStaffDto): Promise<UserSummary> {
    return this.users.createStaff(admin, dto);
  }

  /** A new workshop with its credit account and its first login user. */
  @Post('workshops')
  createWorkshop(
    @CurrentUser() admin: AuthUser,
    @Body() dto: CreateWorkshopDto,
  ): Promise<CreatedWorkshopView> {
    return this.users.createWorkshop(admin, dto);
  }
}

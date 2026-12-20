import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CreditModule } from '../credit/credit.module';
import { PrismaUserAdminRepository } from './repositories/prisma-user-admin.repository';
import { USER_ADMIN_REPOSITORY } from './repositories/user-admin.repository';
import { UserManagementService } from './user-management.service';
import { UsersController } from './users.controller';

/**
 * User management for the supplier admin. Uses the password hasher from the
 * auth module and the credit policy (default payment term) from the credit module.
 */
@Module({
  imports: [AuthModule, CreditModule],
  controllers: [UsersController],
  providers: [
    UserManagementService,
    { provide: USER_ADMIN_REPOSITORY, useClass: PrismaUserAdminRepository },
  ],
})
export class UsersModule {}

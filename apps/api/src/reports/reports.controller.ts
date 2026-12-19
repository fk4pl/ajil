import { Controller, Get } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { ReportsService, type CreditAccountOverview, type Dashboard } from './reports.service';

/** HTTP only. Supplier users only: these figures cover every workshop. */
@Roles(Role.SUPPLIER_ADMIN, Role.SUPPLIER_STAFF)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('dashboard')
  dashboard(): Promise<Dashboard> {
    return this.reports.dashboard();
  }

  @Get('credit-accounts')
  creditAccounts(): Promise<CreditAccountOverview[]> {
    return this.reports.creditAccounts();
  }
}

import { Controller, Get } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';

/**
 * Placeholder controller created in Phase 0. The module owner (Phase 1 (credit rules) and Phase 5 (policy and limit history))
 * replaces the status endpoint with the real ones.
 */
@Roles(Role.SUPPLIER_ADMIN, Role.SUPPLIER_STAFF)
@Controller('credit')
export class CreditController {
  @Get('status')
  status(): { module: string; implemented: boolean } {
    return { module: 'credit', implemented: false };
  }
}

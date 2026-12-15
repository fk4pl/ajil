import { Controller, Get } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';

/**
 * Placeholder controller created in Phase 0. The module owner (Phase 3: payments)
 * replaces the status endpoint with the real ones.
 */
@Roles(Role.SUPPLIER_ADMIN, Role.SUPPLIER_STAFF)
@Controller('payments')
export class PaymentsController {
  @Get('status')
  status(): { module: string; implemented: boolean } {
    return { module: 'payments', implemented: false };
  }
}

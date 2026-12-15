import { Controller, Get } from '@nestjs/common';

/**
 * Placeholder controller created in Phase 0. The module owner (Phase 2: delivery, invoicing and ledger)
 * replaces the status endpoint with the real ones.
 */
@Controller('invoicing')
export class InvoicingController {
  @Get('status')
  status(): { module: string; implemented: boolean } {
    return { module: 'invoicing', implemented: false };
  }
}

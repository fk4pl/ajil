import { Controller, Get } from '@nestjs/common';

/**
 * Placeholder controller created in Phase 0. The module owner (Phase 1: catalogue and orders)
 * replaces the status endpoint with the real ones.
 */
@Controller('catalog')
export class CatalogController {
  @Get('status')
  status(): { module: string; implemented: boolean } {
    return { module: 'catalog', implemented: false };
  }
}

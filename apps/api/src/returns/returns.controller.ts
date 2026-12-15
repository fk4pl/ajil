import { Controller, Get } from '@nestjs/common';

/**
 * Placeholder controller created in Phase 0. The module owner (Phase 4: returns)
 * replaces the status endpoint with the real ones.
 */
@Controller('returns')
export class ReturnsController {
  @Get('status')
  status(): { module: string; implemented: boolean } {
    return { module: 'returns', implemented: false };
  }
}

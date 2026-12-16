import { Controller, Get } from '@nestjs/common';

/**
 * Placeholder controller created in Phase 0. The module owner (Phase 5: reminders and notifications)
 * replaces the status endpoint with the real ones.
 */
@Controller('notifications')
export class NotificationsController {
  @Get('status')
  status(): { module: string; implemented: boolean } {
    return { module: 'notifications', implemented: false };
  }
}

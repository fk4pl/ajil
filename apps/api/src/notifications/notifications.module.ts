import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';

/** Phase 5: reminders and notifications. Register repositories here with their injection tokens. */
@Module({
  controllers: [NotificationsController],
  providers: [],
})
export class NotificationsModule {}

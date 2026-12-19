import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { NotificationService, type NotificationView } from './notification.service';
import { ReminderService, type ReminderRunResult } from './reminder.service';

/**
 * HTTP only. Every logged-in user reads and marks their own notifications;
 * only an admin can start the reminder job by hand (the demo button).
 */
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationService,
    private readonly reminders: ReminderService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<NotificationView[]> {
    return this.notifications.list(user);
  }

  @Patch(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  markRead(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.notifications.markRead(user, id);
  }

  @Roles(Role.SUPPLIER_ADMIN)
  @Post('reminders/run')
  @HttpCode(HttpStatus.OK)
  runReminders(@CurrentUser() user: AuthUser): Promise<ReminderRunResult> {
    return this.reminders.run(user.id);
  }
}

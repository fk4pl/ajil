/**
 * Unread notification counting, shared by the Notifications page and the
 * sidebar badge. Plain functions, so they are unit-tested with node:test.
 */
import type { Notification } from './notificationsApi.ts';

/** The badge shows at most two digits; anything above is "99+". */
const MAX_SHOWN = 99;

/** A notification is unread until the user marks it read (readAt is set). */
export function countUnread(notifications: Pick<Notification, 'readAt'>[]): number {
  return notifications.filter((n) => n.readAt === null).length;
}

/** Text for the sidebar badge: empty for zero, so the badge is not shown. */
export function badgeText(count: number): string {
  if (count <= 0) return '';
  return count > MAX_SHOWN ? `${MAX_SHOWN}+` : String(count);
}

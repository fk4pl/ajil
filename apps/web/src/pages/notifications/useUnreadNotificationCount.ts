import { useQuery } from '@tanstack/react-query';
import { notificationsApi } from './notificationsApi';
import { countUnread } from './unread';

/** New reminders are created by the daily job, so a minute is fresh enough. */
const REFRESH_MS = 60_000;

/**
 * Unread notifications of the logged-in user, for the sidebar badge.
 * It uses the same query key as the Notifications page, so marking one read
 * there (which invalidates ['notifications']) updates the badge as well.
 */
export function useUnreadNotificationCount(enabled: boolean): number {
  const notifications = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationsApi.list,
    enabled,
    refetchInterval: REFRESH_MS,
  });
  return notifications.data ? countUnread(notifications.data) : 0;
}

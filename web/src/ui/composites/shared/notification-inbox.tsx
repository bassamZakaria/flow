import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '@/ui/atoms';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadCount,
} from '@/core/hooks/use-notifications';
import type { Notification, NotificationType } from '@/core/api/endpoints/notifications.api';
import { useClickOutside } from '@/core/hooks/use-click-outside';
import { Avatar } from '@/ui/primitives';

function typeIcon(type: NotificationType) {
  switch (type) {
    case 'MENTION':
      return <Icon name="AtSign" size="sm" className="text-brand-500" />;
    case 'COMMENT_ON_WATCHED':
      return <Icon name="MessageSquare" size="sm" className="text-amber-500" />;
    case 'ASSIGNED_TO_ME':
      return <Icon name="UserPlus" size="sm" className="text-purple-500" />;
    case 'STATUS_CHANGED_ON_WATCHED':
      return <Icon name="CheckCircle2" size="sm" className="text-green-500" />;
    case 'WATCHER_ADDED':
      return <Icon name="Eye" size="sm" className="text-slate-500" />;
    case 'TASK_REMINDER':
      return <Icon name="AlarmClock" size="sm" className="text-rose-500" />;
    case 'TIMER_POMODORO_BREAK':
      return <Icon name="Coffee" size="sm" className="text-orange-500" />;
    default:
      return <Icon name="Activity" size="sm" className="text-slate-400 dark:text-slate-500" />;
  }
}

function describe(entry: Notification): string {
  let payload: Record<string, unknown> = {};
  try {
    payload = entry.payload ? JSON.parse(entry.payload) : {};
  } catch { /* ignore */ }
  switch (entry.type) {
    case 'MENTION':
      return `mentioned you in a comment${payload.excerpt ? `: "${String(payload.excerpt).slice(0, 80)}"` : ''}`;
    case 'COMMENT_ON_WATCHED':
      return 'commented on a task you watch';
    case 'ASSIGNED_TO_ME':
      return payload.title ? `assigned you to "${payload.title}"` : 'assigned a task to you';
    case 'STATUS_CHANGED_ON_WATCHED':
      if (payload.oldStatus && payload.newStatus) {
        return `moved ${payload.title ?? 'a task'} from ${payload.oldStatus} → ${payload.newStatus}`;
      }
      return 'changed status on a task you watch';
    case 'WATCHER_ADDED':
      return 'added you as a watcher';
    case 'TASK_REMINDER':
      return payload.note
        ? `reminder: ${String(payload.note).slice(0, 120)}`
        : `reminder for "${payload.taskTitle ?? 'a task'}"`;
    case 'TIMER_POMODORO_BREAK':
      return payload.phase === 'break'
        ? 'break time — step away from the keyboard'
        : 'back to work — focus session starting';
    default:
      return entry.type;
  }
}

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

export function NotificationInbox() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const panelRef = useClickOutside<HTMLDivElement>(close, open);

  const { data, refetch, isFetching } = useNotifications({ pageSize: 20 });
  const { data: unread } = useUnreadCount();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const items: Notification[] = data?.items ?? [];
  const unreadCount = unread?.count ?? 0;

  function resolveLink(entry: Notification): string | null {
    if (entry.entityType !== 'task' || !entry.projectUuid || !entry.entityUuid) return null;
    return `/list/${entry.projectUuid}?taskUuid=${entry.entityUuid}`;
  }

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
      >
        <Icon name="Bell" size="md" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-4 top-14 z-50 sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 w-auto sm:w-[380px] rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Notifications</h3>
            <div className="flex items-center gap-2">
              <Link
                to="/inbox"
                onClick={close}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                Open inbox →
              </Link>
              <button
                onClick={() => refetch()}
                disabled={isFetching}
                aria-label="Refresh notifications"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50 dark:hover:bg-slate-700 dark:hover:text-slate-300"
                title="Refresh"
                data-cy="notifications-refresh"
              >
                <Icon name="Activity" size="sm" className={isFetching ? 'animate-pulse' : undefined} />
              </button>
              <button
                onClick={() => markAllRead.mutate()}
                disabled={unreadCount === 0 || markAllRead.isPending}
                data-cy="notifications-mark-all-read"
                className="text-xs font-medium text-brand-600 hover:text-brand-700 disabled:cursor-not-allowed disabled:text-slate-400 dark:text-brand-400 dark:hover:text-brand-300 dark:disabled:text-slate-500"
              >
                Mark all read
              </button>
            </div>
          </div>

          <div className="max-h-[480px] overflow-y-auto">
            {items.length === 0 && (
              <div className="flex flex-col items-center gap-2 px-4 py-10">
                <Icon name="Bell" size="xl" className="text-slate-300 dark:text-slate-600" />
                <p className="text-sm text-slate-400 dark:text-slate-500">No notifications yet</p>
              </div>
            )}

            {items.map((entry) => {
              const isUnread = !entry.readAt;
              const actorName = entry.actor
                ? `${entry.actor.firstName} ${entry.actor.lastName}`
                : 'System';
              const href = resolveLink(entry);

              const rowContent = (
                <>
                  <div className="flex w-2 shrink-0 items-start pt-2">
                    {isUnread && <span className="h-2 w-2 rounded-full bg-brand-500" />}
                  </div>
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white dark:border-slate-600 dark:bg-slate-800">
                    {typeIcon(entry.type)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Avatar name={actorName} src={entry.actor?.avatarUrl ?? undefined} size="sm" />
                      <span className="text-xs font-medium text-slate-900 dark:text-slate-100">
                        {actorName}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                      {describe(entry)}
                    </p>
                    <span className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
                      {timeAgo(entry.createdAt)}
                    </span>
                  </div>
                </>
              );

              const onClick = () => {
                if (isUnread) markRead.mutate(entry.uuid);
                setOpen(false);
              };

              if (href) {
                return (
                  <Link
                    key={entry.uuid}
                    to={href}
                    onClick={onClick}
                    data-cy="notification-row"
                    data-notification-link="true"
                    className={`flex gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0 hover:bg-slate-50 focus:bg-slate-100 focus:outline-none dark:border-slate-800 dark:hover:bg-slate-800/50 dark:focus:bg-slate-800 ${
                      isUnread ? '' : 'opacity-70'
                    }`}
                  >
                    {rowContent}
                  </Link>
                );
              }
              return (
                <div
                  key={entry.uuid}
                  data-cy="notification-row"
                  className={`flex cursor-default gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0 dark:border-slate-800 ${
                    isUnread ? '' : 'opacity-70'
                  }`}
                  onClick={onClick}
                >
                  {rowContent}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

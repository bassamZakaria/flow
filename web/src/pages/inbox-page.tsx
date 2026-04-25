import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlarmClock,
  AtSign,
  Bell,
  CheckCircle2,
  Coffee,
  Eye,
  MessageSquare,
  UserPlus,
} from 'lucide-react';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadCount,
} from '@/core/hooks/use-notifications';
import type { Notification, NotificationType } from '@/core/api/endpoints/notifications.api';
import { Avatar } from '@/ui/components/shared/avatar';
import { Button } from '@/ui/primitives/button';
import { PageHeader } from '@/ui/layouts/page-header';
import { PageSpinner } from '@/ui/components/shared/spinner';

const TABS: Array<{ id: 'all' | 'mentions' | 'assigned' | 'watching' | 'reminders'; label: string; type?: NotificationType }> = [
  { id: 'all', label: 'All' },
  { id: 'mentions', label: 'Mentions', type: 'MENTION' },
  { id: 'assigned', label: 'Assigned to me', type: 'ASSIGNED_TO_ME' },
  { id: 'watching', label: 'Watching', type: 'COMMENT_ON_WATCHED' },
  { id: 'reminders', label: 'Reminders', type: 'TASK_REMINDER' },
];

function typeIcon(type: NotificationType) {
  switch (type) {
    case 'MENTION': return <AtSign size={14} className="text-brand-500" />;
    case 'COMMENT_ON_WATCHED': return <MessageSquare size={14} className="text-amber-500" />;
    case 'ASSIGNED_TO_ME': return <UserPlus size={14} className="text-purple-500" />;
    case 'STATUS_CHANGED_ON_WATCHED': return <CheckCircle2 size={14} className="text-green-500" />;
    case 'WATCHER_ADDED': return <Eye size={14} className="text-slate-500 dark:text-slate-400" />;
    case 'TASK_REMINDER': return <AlarmClock size={14} className="text-rose-500" />;
    case 'TIMER_POMODORO_BREAK': return <Coffee size={14} className="text-orange-500" />;
    default: return <Activity size={14} className="text-slate-400 dark:text-slate-500" />;
  }
}

function describe(entry: Notification): string {
  let payload: Record<string, unknown> = {};
  try { payload = entry.payload ? JSON.parse(entry.payload) : {}; } catch { /* ignore */ }
  switch (entry.type) {
    case 'MENTION':
      return `mentioned you${payload.excerpt ? `: "${String(payload.excerpt).slice(0, 120)}"` : ''}`;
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

export function InboxPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('all');
  const [showUnreadOnly, setShowUnreadOnly] = useState(false);

  const activeTab = TABS.find((t) => t.id === tab)!;
  const { data, isLoading } = useNotifications({
    type: activeTab.type,
    unread: showUnreadOnly || undefined,
    pageSize: 50,
  });
  const { data: unread } = useUnreadCount();
  // Pull a snapshot of unread notifications across all types to compute the
  // per-tab count badges without a dedicated backend endpoint.
  const { data: unreadSnapshot } = useNotifications({ unread: true, pageSize: 100 });
  const tabCounts = useMemo(() => {
    const counts: Record<string, number> = { all: unread?.count ?? 0 };
    for (const n of unreadSnapshot?.items ?? []) {
      counts[n.type] = (counts[n.type] ?? 0) + 1;
    }
    return counts;
  }, [unreadSnapshot, unread]);
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const items: Notification[] = data?.items ?? [];
  const unreadCount = unread?.count ?? 0;

  const rows = useMemo(() => items, [items]);

  function resolveLink(entry: Notification): string | null {
    if (entry.entityType !== 'task' || !entry.projectUuid || !entry.entityUuid) return null;
    return `/list/${entry.projectUuid}?taskUuid=${entry.entityUuid}`;
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        breadcrumbs={[{ label: 'Inbox' }]}
        primaryAction={
          <Button
            size="sm"
            onClick={() => markAllRead.mutate()}
            disabled={unreadCount === 0 || markAllRead.isPending}
          >
            Mark all read
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2 dark:border-slate-700">
        <div className="inline-flex gap-0.5 rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
          {TABS.map((t) => {
            const active = t.id === tab;
            const count = t.id === 'all' ? tabCounts.all : (t.type ? tabCounts[t.type] ?? 0 : 0);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={
                  active
                    ? 'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium text-slate-900 bg-white shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }
              >
                {t.label}
                {count > 0 && (
                  <span className="ml-1 rounded-full bg-slate-200 px-1.5 text-[10px] font-medium text-slate-700 dark:bg-slate-600 dark:text-slate-100">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <label className="ml-2 inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
          <input
            type="checkbox"
            checked={showUnreadOnly}
            onChange={(e) => setShowUnreadOnly(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300"
          />
          Unread only
        </label>
        {unreadCount > 0 && (
          <span className="inline-flex h-5 shrink-0 items-center justify-center rounded-full bg-brand-500/10 px-2 text-xs font-semibold text-brand-600 dark:text-brand-400">
            {unreadCount} unread
          </span>
        )}
      </div>

      {isLoading ? (
        <PageSpinner label="Loading inbox…" />
      ) : rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-20 text-slate-400 dark:text-slate-500">
          <Bell size={28} />
          <p className="text-sm">You're all caught up.</p>
        </div>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((entry) => {
            const isUnread = !entry.readAt;
            const actorName = entry.actor
              ? `${entry.actor.firstName} ${entry.actor.lastName}`
              : 'System';
            const href = resolveLink(entry);
            const onClick = () => { if (isUnread) markRead.mutate(entry.uuid); };
            const body = (
              <div className="flex gap-3 px-2 py-3">
                <div className="flex w-2 shrink-0 items-start pt-2">
                  {isUnread && <span className="h-2 w-2 rounded-full bg-brand-500" />}
                </div>
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white dark:border-slate-600 dark:bg-slate-800">
                  {typeIcon(entry.type)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Avatar name={actorName} src={entry.actor?.avatarUrl ?? undefined} size="sm" />
                    <span className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      {actorName}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{describe(entry)}</span>
                  </div>
                  <span className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
                    {timeAgo(entry.createdAt)}
                  </span>
                </div>
              </div>
            );
            return (
              <li key={entry.uuid} className={isUnread ? '' : 'opacity-70'}>
                {href ? (
                  <Link to={href} onClick={onClick} className="block hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    {body}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={onClick}
                    aria-label="Mark notification as read"
                    className="block w-full text-left cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    {body}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

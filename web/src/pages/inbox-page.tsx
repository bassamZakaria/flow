import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '@/ui/atoms';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadCount,
} from '@/core/hooks/use-notifications';
import type { Notification, NotificationType } from '@/core/api/endpoints/notifications.api';
import { Avatar, Button, EmptyState, PageSpinner } from '@/ui/primitives';
import { PageHeader } from '@/ui/layouts/page-header';

const TABS: Array<{ id: 'all' | 'mentions' | 'assigned' | 'watching' | 'reminders'; label: string; type?: NotificationType }> = [
  { id: 'all', label: 'All' },
  { id: 'mentions', label: 'Mentions', type: 'MENTION' },
  { id: 'assigned', label: 'Assigned to me', type: 'ASSIGNED_TO_ME' },
  { id: 'watching', label: 'Watching', type: 'COMMENT_ON_WATCHED' },
  { id: 'reminders', label: 'Reminders', type: 'TASK_REMINDER' },
];

function typeIcon(type: NotificationType) {
  switch (type) {
    case 'MENTION': return <Icon name="AtSign" size="sm" className="text-brand-500" />;
    case 'COMMENT_ON_WATCHED': return <Icon name="MessageSquare" size="sm" className="text-amber-500" />;
    case 'ASSIGNED_TO_ME': return <Icon name="UserPlus" size="sm" className="text-purple-500" />;
    case 'STATUS_CHANGED_ON_WATCHED': return <Icon name="CheckCircle2" size="sm" className="text-green-500" />;
    case 'WATCHER_ADDED': return <Icon name="Eye" size="sm" className="text-slate-500 dark:text-slate-400" />;
    case 'TASK_REMINDER': return <Icon name="AlarmClock" size="sm" className="text-rose-500" />;
    case 'TIMER_POMODORO_BREAK': return <Icon name="Coffee" size="sm" className="text-orange-500" />;
    default: return <Icon name="Activity" size="sm" className="text-slate-400 dark:text-slate-500" />;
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

  const [groupByTask, setGroupByTask] = useState(true);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  type Row =
    | { kind: 'single'; entry: Notification }
    | { kind: 'group'; key: string; entries: Notification[]; primary: Notification };

  const rows = useMemo<Row[]>(() => {
    if (!groupByTask) return items.map((entry) => ({ kind: 'single', entry }));
    const buckets = new Map<string, Notification[]>();
    const ungrouped: Notification[] = [];
    for (const entry of items) {
      if (entry.entityType === 'task' && entry.entityUuid) {
        const key = entry.entityUuid;
        const list = buckets.get(key);
        if (list) list.push(entry);
        else buckets.set(key, [entry]);
      } else {
        ungrouped.push(entry);
      }
    }
    const result: Row[] = [];
    const seenOrder = new Set<string>();
    for (const entry of items) {
      if (entry.entityType === 'task' && entry.entityUuid) {
        if (seenOrder.has(entry.entityUuid)) continue;
        seenOrder.add(entry.entityUuid);
        const entries = buckets.get(entry.entityUuid)!;
        if (entries.length === 1) {
          result.push({ kind: 'single', entry: entries[0] });
        } else {
          result.push({ kind: 'group', key: entry.entityUuid, entries, primary: entries[0] });
        }
      } else {
        result.push({ kind: 'single', entry });
      }
    }
    // ungrouped remain inline in their original position
    return result;
  }, [items, groupByTask]);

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
                  <span className="ml-1 rounded-full bg-slate-200 px-1.5 text-2xs font-medium text-slate-700 dark:bg-slate-600 dark:text-slate-100">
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
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
          <input
            type="checkbox"
            checked={groupByTask}
            onChange={(e) => setGroupByTask(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300"
          />
          Group by task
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
        <EmptyState
          icon="Bell"
          title="You're all caught up"
          description="No new notifications. Mentions, assignments, and replies will show up here."
        />
      ) : (
        <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((row) => {
            if (row.kind === 'single') {
              return (
                <NotificationRow
                  key={row.entry.uuid}
                  entry={row.entry}
                  href={resolveLink(row.entry)}
                  onMarkRead={() => {
                    if (!row.entry.readAt) markRead.mutate(row.entry.uuid);
                  }}
                />
              );
            }
            const expanded = !!expandedGroups[row.key];
            const groupHasUnread = row.entries.some((e) => !e.readAt);
            return (
              <li key={row.key} className={groupHasUnread ? '' : 'opacity-70'}>
                <button
                  type="button"
                  onClick={() => setExpandedGroups((prev) => ({ ...prev, [row.key]: !prev[row.key] }))}
                  className="flex w-full items-center gap-3 px-2 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  aria-expanded={expanded}
                  aria-label={expanded ? 'Collapse notification group' : 'Expand notification group'}
                >
                  <div className="flex w-2 shrink-0 items-start pt-2">
                    {groupHasUnread && <span className="h-2 w-2 rounded-full bg-brand-500" />}
                  </div>
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white dark:border-slate-600 dark:bg-slate-800">
                    {typeIcon(row.primary.type)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-slate-900 dark:text-slate-100">
                        {row.entries.length} updates on the same task
                      </span>
                      <span className="rounded-full bg-slate-200 px-1.5 text-2xs font-medium text-slate-700 dark:bg-slate-600 dark:text-slate-100">
                        +{row.entries.length - 1} more
                      </span>
                    </div>
                    <span className="mt-0.5 block text-xs text-slate-400 dark:text-slate-500">
                      Latest: {timeAgo(row.primary.createdAt)}
                    </span>
                  </div>
                  <Icon
                    name={expanded ? 'ChevronDown' : 'ChevronRight'}
                    size="sm"
                    className="shrink-0 text-slate-400 dark:text-slate-500"
                  />
                </button>
                {expanded && (
                  <ul className="ml-9 border-l border-slate-200 pl-2 dark:border-slate-700">
                    {row.entries.map((entry) => (
                      <NotificationRow
                        key={entry.uuid}
                        entry={entry}
                        href={resolveLink(entry)}
                        onMarkRead={() => {
                          if (!entry.readAt) markRead.mutate(entry.uuid);
                        }}
                      />
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

interface NotificationRowProps {
  entry: Notification;
  href: string | null;
  onMarkRead: () => void;
}

function NotificationRow({ entry, href, onMarkRead }: NotificationRowProps) {
  const isUnread = !entry.readAt;
  const actorName = entry.actor
    ? `${entry.actor.firstName} ${entry.actor.lastName}`
    : 'System';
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
    <li className={isUnread ? '' : 'opacity-70'}>
      {href ? (
        <Link to={href} onClick={onMarkRead} className="block hover:bg-slate-50 dark:hover:bg-slate-800/50">
          {body}
        </Link>
      ) : (
        <button
          type="button"
          onClick={onMarkRead}
          aria-label="Mark notification as read"
          className="block w-full text-left cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
        >
          {body}
        </button>
      )}
    </li>
  );
}

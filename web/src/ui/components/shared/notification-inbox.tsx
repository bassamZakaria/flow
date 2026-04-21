import { useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowRightLeft,
  Bell,
  CheckCircle2,
  Edit3,
  MessageSquare,
  Plus,
  Tag,
  UserPlus,
} from 'lucide-react';
import { activityApi, ActivityEntry } from '@/core/api/endpoints/activity.api';
import { useClickOutside } from '@/core/hooks/use-click-outside';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import { Avatar } from './avatar';

const LAST_READ_KEY = 'fp-notifications-last-read';

function getLastRead(): number {
  try {
    return parseInt(localStorage.getItem(LAST_READ_KEY) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

function actionIcon(action: string) {
  switch (action) {
    case 'CREATED':
      return <Plus size={14} className="text-green-500" />;
    case 'STATUS_CHANGED':
      return <ArrowRightLeft size={14} className="text-blue-500" />;
    case 'ASSIGNED':
    case 'UNASSIGNED':
      return <UserPlus size={14} className="text-purple-500" />;
    case 'COMMENTED':
      return <MessageSquare size={14} className="text-amber-500" />;
    case 'COMPLETED':
      return <CheckCircle2 size={14} className="text-green-500" />;
    case 'UPDATED':
    case 'FIELD_CHANGED':
      return <Edit3 size={14} className="text-slate-500" />;
    case 'TAGGED':
    case 'LABEL_ADDED':
    case 'LABEL_REMOVED':
      return <Tag size={14} className="text-pink-500" />;
    default:
      return <Activity size={14} className="text-slate-400" />;
  }
}

function humanize(s: string): string {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function describeAction(
  action: string,
  oldValue?: string | null,
  newValue?: string | null,
  metadata?: Record<string, unknown> | null,
): string {
  switch (action) {
    case 'CREATED':
      return 'created a task';
    case 'STATUS_CHANGED':
      if (oldValue && newValue) return `changed status from ${humanize(oldValue)} to ${humanize(newValue)}`;
      if (newValue) return `set status to ${humanize(newValue)}`;
      return 'changed the status';
    case 'ASSIGNED':
      return newValue ? `assigned to ${newValue}` : 'assigned a user';
    case 'UNASSIGNED':
      return oldValue ? `unassigned ${oldValue}` : 'removed an assignee';
    case 'COMMENTED':
      return 'added a comment';
    case 'COMPLETED':
      return 'marked as completed';
    case 'UPDATED':
    case 'FIELD_CHANGED': {
      const field = metadata?.field as string | undefined;
      if (field) {
        if (oldValue && newValue) return `changed ${humanize(field)} from "${oldValue}" to "${newValue}"`;
        if (newValue) return `set ${humanize(field)} to "${newValue}"`;
        return `updated ${humanize(field)}`;
      }
      return 'updated a task';
    }
    case 'LABEL_ADDED':
      return newValue ? `added label "${newValue}"` : 'added a label';
    case 'LABEL_REMOVED':
      return oldValue ? `removed label "${oldValue}"` : 'removed a label';
    default:
      return humanize(action).toLowerCase();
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
  const [lastRead, setLastRead] = useState(getLastRead);

  const close = useCallback(() => setOpen(false), []);
  const panelRef = useClickOutside<HTMLDivElement>(close, open);

  const { data, refetch, isFetching } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => activityApi.list({ pageSize: 20 }),
    refetchInterval: 10_000,
  });

  // Resolve projectUuid from cached projects when the backend doesn't send it.
  const { workspace } = useCurrentWorkspace();
  const { data: projectsData } = useProjectsForWorkspace(workspace?.uuid);
  const projectIdToUuid = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of projectsData?.items ?? []) map.set(p.id, p.uuid);
    return map;
  }, [projectsData]);

  const items: ActivityEntry[] = data?.items ?? [];
  const unreadCount = items.filter((i) => new Date(i.createdAt).getTime() > lastRead).length;

  function markAllRead() {
    if (unreadCount === 0) return;
    const now = Date.now();
    localStorage.setItem(LAST_READ_KEY, String(now));
    setLastRead(now);
  }

  function resolveLink(entry: ActivityEntry): string | null {
    if (entry.entityType !== 'TASK') return null;
    const projectUuid =
      entry.projectUuid ??
      (entry.projectId != null ? projectIdToUuid.get(entry.projectId) : undefined);
    if (!projectUuid) return null;
    const taskUuid = entry.entityUuid;
    return taskUuid
      ? `/list/${projectUuid}?taskUuid=${taskUuid}`
      : `/list/${projectUuid}`;
  }

  return (
    <div className="relative" ref={panelRef}>
      {/* Bell button */}
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
      >
        <Bell size={16} />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown panel */}
      {open && (
        <div className="fixed inset-x-4 top-14 z-50 sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 w-auto sm:w-[380px] rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Notifications</h3>
            <div className="flex items-center gap-2">
              <button
                onClick={() => refetch()}
                disabled={isFetching}
                aria-label="Refresh notifications"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50 dark:hover:bg-slate-700 dark:hover:text-slate-300"
                title="Refresh"
                data-cy="notifications-refresh"
              >
                <Activity size={14} className={isFetching ? 'animate-pulse' : undefined} />
              </button>
              <button
                onClick={markAllRead}
                disabled={unreadCount === 0}
                aria-disabled={unreadCount === 0}
                data-cy="notifications-mark-all-read"
                className="text-xs font-medium text-brand-600 hover:text-brand-700 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:text-slate-400 dark:text-brand-400 dark:hover:text-brand-300 dark:disabled:text-slate-500"
              >
                Mark all read
              </button>
            </div>
          </div>

          {/* List */}
          <div className="max-h-[480px] overflow-y-auto">
            {items.length === 0 && (
              <div className="flex flex-col items-center gap-2 px-4 py-10">
                <Bell size={24} className="text-slate-300 dark:text-slate-600" />
                <p className="text-sm text-slate-400 dark:text-slate-500">No notifications yet</p>
              </div>
            )}

            {items.map((entry) => {
              const isUnread = new Date(entry.createdAt).getTime() > lastRead;
              const actorName = entry.actor
                ? `${entry.actor.firstName} ${entry.actor.lastName}`
                : 'System';
              const href = resolveLink(entry);

              const rowContent = (
                <>
                  {/* Unread dot */}
                  <div className="flex w-2 shrink-0 items-start pt-2">
                    {isUnread && (
                      <span className="h-2 w-2 rounded-full bg-brand-500" />
                    )}
                  </div>

                  {/* Action icon */}
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white dark:border-slate-600 dark:bg-slate-800">
                    {actionIcon(entry.action)}
                  </div>

                  {/* Content */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Avatar name={actorName} size="sm" />
                      <span className="text-xs font-medium text-slate-900 dark:text-slate-100">
                        {actorName}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                      {describeAction(entry.action, entry.oldValue, entry.newValue, entry.metadata)}
                    </p>
                    <span className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                      {timeAgo(entry.createdAt)}
                    </span>
                  </div>
                </>
              );

              if (href) {
                return (
                  <Link
                    key={entry.uuid}
                    to={href}
                    onClick={() => setOpen(false)}
                    data-cy="notification-row"
                    data-notification-link="true"
                    className="flex gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0 hover:bg-slate-50 focus:bg-slate-100 focus:outline-none dark:border-slate-800 dark:hover:bg-slate-800/50 dark:focus:bg-slate-800"
                  >
                    {rowContent}
                  </Link>
                );
              }
              return (
                <div
                  key={entry.uuid}
                  data-cy="notification-row"
                  className="flex cursor-default gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0 dark:border-slate-800"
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

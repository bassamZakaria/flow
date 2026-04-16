import { useState } from 'react';
import {
  Activity,
  ArrowRightLeft,
  CheckCircle2,
  Edit3,
  MessageSquare,
  Plus,
  Tag,
  UserPlus,
} from 'lucide-react';
import { useActivity } from '@/core/hooks/use-activity';
import { Avatar } from '../shared/avatar';

interface Props {
  taskId: number;
}

const INITIAL_LIMIT = 20;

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

function describeAction(action: string, oldValue?: string | null, newValue?: string | null, metadata?: Record<string, unknown> | null): string {
  switch (action) {
    case 'CREATED':
      return 'created this task';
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
        const oldParsed = parseFieldValue(oldValue, field);
        const newParsed = parseFieldValue(newValue, field);
        if (oldParsed && newParsed) return `changed ${humanize(field)} from "${oldParsed}" to "${newParsed}"`;
        if (newParsed) return `set ${humanize(field)} to "${newParsed}"`;
        if (oldParsed) return `removed ${humanize(field)} (was "${oldParsed}")`;
        return `updated ${humanize(field)}`;
      }
      return 'updated this task';
    }
    case 'LABEL_ADDED':
      return newValue ? `added label "${newValue}"` : 'added a label';
    case 'LABEL_REMOVED':
      return oldValue ? `removed label "${oldValue}"` : 'removed a label';
    default:
      return humanize(action).toLowerCase();
  }
}

function parseFieldValue(raw: string | null | undefined, field: string): string | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw);
    const val = typeof obj === 'object' && obj !== null ? obj[field] : obj;
    if (val === null || val === undefined) return null;
    if (field === 'estimatedTotalMinutes') {
      const m = Number(val);
      if (m === 0) return null;
      const h = Math.floor(m / 60);
      return h > 0 ? `${h}h ${m % 60}m` : `${m}m`;
    }
    return String(val);
  } catch {
    return raw;
  }
}

function humanize(s: string): string {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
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

export function ActivitySection({ taskId }: Props) {
  const { data, isLoading } = useActivity({ entityType: 'task', entityId: taskId });
  const [showAll, setShowAll] = useState(false);

  const items = data?.items ?? [];
  const total = data?.meta?.total ?? items.length;
  const displayed = showAll ? items : items.slice(0, INITIAL_LIMIT);
  const hasMore = !showAll && items.length > INITIAL_LIMIT;

  if (isLoading) {
    return (
      <div className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">
        Loading activity...
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-slate-200 p-6 text-center dark:border-slate-600">
        <Activity size={24} className="mx-auto mb-2 text-slate-300 dark:text-slate-600" />
        <p className="text-sm text-slate-400 dark:text-slate-500">No activity recorded yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {displayed.map((entry, idx) => {
        const actorName = entry.actor
          ? `${entry.actor.firstName} ${entry.actor.lastName}`
          : 'System';
        const isLast = idx === displayed.length - 1;

        return (
          <div key={entry.uuid} className="flex gap-3">
            {/* Timeline connector */}
            <div className="flex flex-col items-center">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white dark:border-slate-600 dark:bg-slate-800">
                {actionIcon(entry.action)}
              </div>
              {!isLast && (
                <div className="w-px flex-1 bg-slate-200 dark:bg-slate-700" />
              )}
            </div>

            {/* Content */}
            <div className="flex-1 pb-4">
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {actorName}
                </span>
                <span className="text-sm text-slate-600 dark:text-slate-400">
                  {describeAction(entry.action, entry.oldValue, entry.newValue, entry.metadata)}
                </span>
              </div>
              <span className="text-xs text-slate-400 dark:text-slate-500">
                {timeAgo(entry.createdAt)}
              </span>
            </div>
          </div>
        );
      })}

      {hasMore && (
        <button
          onClick={() => setShowAll(true)}
          className="w-full rounded-md py-2 text-center text-sm font-medium text-brand-600 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-slate-800"
        >
          Show all {total > items.length ? total : items.length} activities
        </button>
      )}
    </div>
  );
}

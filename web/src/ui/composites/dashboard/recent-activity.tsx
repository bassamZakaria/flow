import { useState } from 'react';
import { Icon } from '@/ui/atoms';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@/ui/primitives/card';
import { activityApi, ActivityEntry } from '@/core/api/endpoints/activity.api';
import { humanizeStatus } from '@/core/utils/formatters';

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  return `${days}d ago`;
}

function actorName(entry: ActivityEntry): string {
  if (entry.actor) return `${entry.actor.firstName} ${entry.actor.lastName}`;
  return 'System';
}

function isJsonish(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.startsWith('{') || trimmed.startsWith('[');
}

function prettifyKey(s: string): string {
  return s
    .replace(/[._]/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .trim();
}

/**
 * Build a human sentence describing the activity. Avoids ever rendering
 * raw JSON (`{...}`) inline — that goes behind a "Show details" toggle.
 */
function humanizeAction(entry: ActivityEntry): string {
  const action = entry.action;
  const lower = action.toLowerCase();
  const entity = prettifyKey(entry.entityType);

  if (lower.includes('status')) {
    if (entry.newValue && !isJsonish(entry.newValue)) {
      return `moved to ${humanizeStatus(entry.newValue)}`;
    }
    return `changed ${entity} status`;
  }

  if (lower.includes('member') && (lower.includes('add') || lower.includes('admit'))) {
    const role = (entry.metadata?.role as string | undefined) ?? '';
    const userName = (entry.metadata?.userName as string | undefined) ?? 'a member';
    return role ? `added ${userName} as ${role}` : `added ${userName}`;
  }

  if (lower.includes('lifecycle') && lower.includes('assign')) {
    const step = (entry.metadata?.step as string | undefined) ?? 'step';
    const userName = (entry.metadata?.userName as string | undefined) ?? 'a member';
    return `assigned ${step} to ${userName}`;
  }

  // Fall-back: prettified action key, optionally with humanized newValue
  // (only when newValue is a plain string, never raw JSON).
  const base = prettifyKey(action);
  if (entry.newValue && !isJsonish(entry.newValue)) {
    return `${base}: ${humanizeStatus(entry.newValue)}`;
  }
  return `${base} ${entity}`.trim();
}

function actionIcon(action: string): string {
  switch (action) {
    case 'CREATE': return 'text-green-500';
    case 'UPDATE': return 'text-blue-500';
    case 'DELETE': return 'text-red-500';
    case 'MOVE': return 'text-yellow-500';
    default: return 'text-slate-400';
  }
}

export function RecentActivity() {
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard-activity'],
    queryFn: () => activityApi.list({ pageSize: 10 }),
  });

  const entries = data?.items ?? [];

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
        <Icon name="Activity" size="md" className="text-brand-500" />
        Recent Activity
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-10 animate-pulse rounded-md bg-slate-100 dark:bg-slate-700" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="flex h-24 items-center justify-center text-sm text-slate-400 dark:text-slate-500">
          No activity yet
        </div>
      ) : (
        <div className="space-y-1">
          {entries.map((entry) => (
            <ActivityRow key={entry.uuid} entry={entry} />
          ))}
        </div>
      )}
    </Card>
  );
}

function ActivityRow({ entry }: { entry: ActivityEntry }) {
  const [showDetails, setShowDetails] = useState(false);
  const hasDetails =
    isJsonish(entry.newValue) ||
    isJsonish(entry.oldValue) ||
    (entry.metadata && Object.keys(entry.metadata).length > 0);

  return (
    <div className="flex items-start gap-3 rounded-md px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-700/50">
      <div className="mt-1.5 flex flex-col items-center">
        <div className={`h-2 w-2 rounded-full ${actionIcon(entry.action).replace('text-', 'bg-')}`} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-sm text-slate-900 dark:text-slate-100">
          <span className="font-medium">{actorName(entry)}</span>{' '}
          <span className="text-slate-500 dark:text-slate-400">{humanizeAction(entry)}</span>
        </div>
        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400 dark:text-slate-400">
          <span>{timeAgo(entry.createdAt)}</span>
          {hasDetails && (
            <button
              type="button"
              onClick={() => setShowDetails((v) => !v)}
              className="text-brand-600 hover:underline dark:text-brand-400"
              aria-expanded={showDetails}
            >
              {showDetails ? 'Hide details' : 'Show details'}
            </button>
          )}
        </div>
        {showDetails && hasDetails && (
          <pre className="mt-1.5 max-h-40 overflow-auto rounded bg-slate-100 p-2 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
{JSON.stringify(
  {
    ...(entry.oldValue ? { oldValue: entry.oldValue } : {}),
    ...(entry.newValue ? { newValue: entry.newValue } : {}),
    ...(entry.metadata ? { metadata: entry.metadata } : {}),
  },
  null,
  2,
)}
          </pre>
        )}
      </div>
    </div>
  );
}

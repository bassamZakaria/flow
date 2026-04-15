import { useQuery } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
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

function actionLabel(entry: ActivityEntry): string {
  const action = entry.action.toLowerCase().replace(/_/g, ' ');
  const entity = entry.entityType.toLowerCase().replace(/_/g, ' ');
  return `${action} ${entity}`;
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
        <Activity size={16} className="text-brand-500" />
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
            <div
              key={entry.uuid}
              className="flex items-start gap-3 rounded-md px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-700/50"
            >
              {/* Timeline dot */}
              <div className="mt-1.5 flex flex-col items-center">
                <div className={`h-2 w-2 rounded-full ${actionIcon(entry.action).replace('text-', 'bg-')}`} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="text-sm text-slate-900 dark:text-slate-100">
                  <span className="font-medium">{actorName(entry)}</span>{' '}
                  <span className="text-slate-500 dark:text-slate-400">{actionLabel(entry)}</span>
                  {entry.newValue && (
                    <span className="ml-1 text-slate-600 dark:text-slate-300">
                      &rarr; {humanizeStatus(entry.newValue)}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">{timeAgo(entry.createdAt)}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

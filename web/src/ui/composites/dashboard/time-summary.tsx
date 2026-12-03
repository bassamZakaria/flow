import { useQuery } from '@tanstack/react-query';
import { Icon } from '@/ui/atoms';
import { Card } from '@/ui/primitives';
import { apiClient } from '@/core/api/client';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { TimeEntry } from '@/core/types/domain';
import { formatDuration } from '@/core/utils/formatters';

function startOfWeek(): string {
  const d = new Date();
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday
  const monday = new Date(d);
  monday.setDate(diff);
  monday.setHours(0, 0, 0, 0);
  return monday.toISOString();
}

function startOfMonth(): string {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function computeMinutes(entries: TimeEntry[]): number {
  return entries.reduce((sum, e) => {
    if (e.durationMinutes) return sum + e.durationMinutes;
    if (e.startTime && e.endTime) {
      const diff = new Date(e.endTime).getTime() - new Date(e.startTime).getTime();
      return sum + Math.round(diff / 60000);
    }
    return sum;
  }, 0);
}

export function TimeSummary() {
  const workspaceUuid = useCurrentWorkspace().workspace?.uuid;
  const { data: weekData, isLoading: weekLoading } = useQuery({
    queryKey: ['dashboard-time-week', workspaceUuid],
    queryFn: () =>
      apiClient.get<{ items: TimeEntry[]; meta: unknown }>('/time-entries', {
        workspaceUuid,
        pageSize: 100,
        from: startOfWeek(),
      }),
    enabled: !!workspaceUuid,
  });

  const { data: monthData, isLoading: monthLoading } = useQuery({
    queryKey: ['dashboard-time-month', workspaceUuid],
    queryFn: () =>
      apiClient.get<{ items: TimeEntry[]; meta: unknown }>('/time-entries', {
        workspaceUuid,
        pageSize: 100,
        from: startOfMonth(),
      }),
    enabled: !!workspaceUuid,
  });

  const isLoading = !workspaceUuid || weekLoading || monthLoading;
  const weekEntries = weekData?.items ?? [];
  const monthEntries = monthData?.items ?? [];

  const weekMinutes = computeMinutes(weekEntries);
  const monthMinutes = computeMinutes(monthEntries);
  const runningCount = weekEntries.filter((e) => !e.endTime).length;
  const isEmpty = !isLoading && weekMinutes === 0 && monthMinutes === 0 && runningCount === 0;

  if (isEmpty) {
    return (
      <Card className="p-5">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
          <Icon name="Clock" size="md" className="text-brand-500" />
          Time Tracking
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          No time logged this week — start a timer.
        </p>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
        <Icon name="Clock" size="md" className="text-brand-500" />
        Time Tracking
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-md bg-slate-100 dark:bg-slate-700" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {/* This week */}
          <div className="rounded-lg border border-blue-100 bg-blue-50/50 p-4 dark:border-blue-900/30 dark:bg-blue-900/10">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  This Week
                </div>
                <div className="mt-1 text-2xl font-bold text-blue-700 dark:text-blue-300">
                  {formatDuration(weekMinutes)}
                </div>
              </div>
              <div className="rounded-lg bg-blue-100 p-2.5 dark:bg-blue-800/40">
                <Icon name="Clock" size="lg" className="text-blue-600 dark:text-blue-400" />
              </div>
            </div>
            <div className="mt-2 text-xs text-blue-500 dark:text-blue-400">
              {weekEntries.length} entries
            </div>
          </div>

          {/* This month */}
          <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 p-4 dark:border-emerald-900/30 dark:bg-emerald-900/10">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  This Month
                </div>
                <div className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                  {formatDuration(monthMinutes)}
                </div>
              </div>
              <div className="rounded-lg bg-emerald-100 p-2.5 dark:bg-emerald-800/40">
                <Icon name="TrendingUp" size="lg" className="text-emerald-600 dark:text-emerald-400" />
              </div>
            </div>
            <div className="mt-2 text-xs text-emerald-500 dark:text-emerald-400">
              {monthEntries.length} entries
            </div>
          </div>

          {/* Running timers */}
          {runningCount > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-800 dark:bg-amber-900/20">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" />
              </span>
              <span className="text-sm font-medium text-amber-700 dark:text-amber-400">
                {runningCount} timer{runningCount > 1 ? 's' : ''} running
              </span>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { apiClient } from '@/core/api/client';
import { useWorkspaces } from '@/core/hooks/use-workspaces';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import { useUsers } from '@/core/hooks/use-users';
import { Card } from '@/ui/primitives/card';
import { Input } from '@/ui/primitives/input';
import { Avatar } from '@/ui/components/shared/avatar';
import { Badge } from '@/ui/components/shared/badge';
import { formatDuration, humanizeStatus, statusColor } from '@/core/utils/formatters';
import { Task, TimeEntry, User, TaskPhase } from '@/core/types/domain';
import { Paginated } from '@/core/types/api';

interface MemberReport {
  user: User;
  totalMinutes: number;
  entries: TimeEntry[];
  activeTasks: Task[];
  overdueTasks: Task[];
  todayTasks: Task[];
  missingDataTasks: Task[];
}

export function StandupPage() {
  const { data: wsData } = useWorkspaces();
  const ws = wsData?.items?.[0];
  const { data: projData } = useProjectsForWorkspace(ws?.uuid);
  const projects = projData?.items ?? [];
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];

  const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10));
  const dayStart = new Date(reportDate + 'T00:00:00');
  const dayEnd = new Date(reportDate + 'T23:59:59');
  const dayName = dayStart.toLocaleDateString('en-US', { weekday: 'long' });
  const fullDate = dayStart.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  // Fetch all tasks + time entries for the day
  const firstProject = projects[0];
  const { data: tasksData } = useQuery({
    queryKey: ['standup-tasks', firstProject?.uuid],
    queryFn: () => apiClient.get<Paginated<Task>>(`/projects/${firstProject!.uuid}/tasks`, { pageSize: 500 }),
    enabled: !!firstProject,
  });
  const allTasks = tasksData?.items ?? [];

  const { data: entriesData } = useQuery({
    queryKey: ['standup-entries', reportDate],
    queryFn: () =>
      apiClient.get<{ items: TimeEntry[]; meta: unknown }>('/time-entries', {
        from: dayStart.toISOString(),
        to: dayEnd.toISOString(),
        pageSize: 500,
      }),
  });
  const entries = entriesData?.items ?? [];

  const reports = useMemo(() => {
    const now = new Date();
    return users.map((user): MemberReport => {
      const userEntries = entries.filter((e) => e.userId === user.id);
      const totalMinutes = userEntries.reduce((s, e) => s + (e.durationMinutes ?? 0), 0);

      const activeTasks = allTasks.filter((t) => t.overallStatus === 'ACTIVE');
      const overdueTasks = allTasks.filter((t) => t.dueDate && new Date(t.dueDate) < now && t.overallStatus !== 'DONE');
      const todayTasks = allTasks.filter((t) => {
        if (!t.dueDate) return false;
        const d = new Date(t.dueDate);
        return d.toDateString() === now.toDateString();
      });
      const missingDataTasks = allTasks.filter(
        (t) => t.overallStatus !== 'DONE' && (!t.dueDate || t.estimatedTotalMinutes === 0),
      );

      return { user, totalMinutes, entries: userEntries, activeTasks, overdueTasks, todayTasks, missingDataTasks };
    }).sort((a, b) => b.totalMinutes - a.totalMinutes);
  }, [users, entries, allTasks]);

  const totalLogged = reports.reduce((s, r) => s + r.totalMinutes, 0);
  const membersWithLogs = reports.filter((r) => r.totalMinutes > 0).length;
  const overdueCount = reports[0]?.overdueTasks?.length ?? 0;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header — matches clickup-cli-ops format */}
      <Card className="p-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Daily Standup Summary</h1>
        <div className="mt-1 flex items-center gap-2 text-slate-500 dark:text-slate-400">
          <CalendarClock size={16} />
          <span>{fullDate}</span>
        </div>
        <div className="mt-1 text-sm text-slate-400 dark:text-slate-500">
          {'─'.repeat(30)}
        </div>

        <div className="mt-3 flex items-center gap-2">
          <label className="text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Report date:</label>
          <Input
            type="date"
            value={reportDate}
            onChange={(e) => setReportDate(e.target.value)}
            className="w-40"
          />
        </div>
      </Card>

      {/* Summary line */}
      <div className="text-sm text-slate-600 dark:text-slate-400">
        Total: {users.length} people logged {formatDuration(totalLogged)} | {membersWithLogs} active on {dayName}
        {overdueCount > 0 && <span className="ml-2 text-red-500">| {overdueCount} overdue tasks</span>}
      </div>

      {/* Per-member sections — matches clickup-cli-ops format */}
      {reports.map((r) => {
        const emoji = r.totalMinutes === 0 ? '⏳' : r.totalMinutes < 300 ? '⏳' : '✅';
        const suffix = r.totalMinutes > 0 && r.totalMinutes < 300 ? ' — under 5h' : '';

        return (
          <Card key={r.user.uuid} className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-lg">{emoji}</span>
                <Avatar name={`${r.user.firstName} ${r.user.lastName}`} />
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {r.user.firstName} {r.user.lastName}
                  </span>
                  <span className="ml-2 text-sm text-slate-500 dark:text-slate-400">
                    — <Clock size={12} className="inline" /> {formatDuration(r.totalMinutes)} {dayName}{suffix}
                  </span>
                </div>
              </div>
            </div>

            {r.entries.length > 0 && (
              <div className="mt-3">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <Clock size={12} className="mr-1 inline" /> Logged Time — {dayName}:
                </div>
                <ul className="mt-1 space-y-1 text-sm">
                  {r.entries.map((e, i) => (
                    <li key={e.uuid} className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                      <span className="text-slate-400">{i + 1}.</span>
                      <span>{e.task?.title ?? `Task #${e.taskId}`}</span>
                      {e.durationMinutes && (
                        <span className="text-xs text-slate-500">— {formatDuration(e.durationMinutes)}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {r.entries.length === 0 && (
              <div className="mt-2 text-sm text-slate-400 dark:text-slate-500">No records.</div>
            )}

            {/* Overdue */}
            {r.overdueTasks.length > 0 && (
              <div className="mt-3">
                <div className="flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400">
                  <AlertTriangle size={12} /> Overdue ({r.overdueTasks.length}):
                </div>
                <ul className="mt-1 space-y-0.5 text-sm">
                  {r.overdueTasks.slice(0, 5).map((t) => (
                    <li key={t.uuid} className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                      <span className="text-red-500">🔴</span>
                      <span>{t.title}</span>
                      <Badge tone={statusColor(t.overallStatus)} className="text-[10px]">{humanizeStatus(t.overallStatus)}</Badge>
                      {t.dueDate && <span className="text-xs text-slate-400">Due {new Date(t.dueDate).toLocaleDateString()}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Missing data */}
            {r.missingDataTasks.length > 0 && (
              <div className="mt-3">
                <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                  📋 Missing Estimate / Due Date ({r.missingDataTasks.length}):
                </div>
                <ul className="mt-1 space-y-0.5 text-sm">
                  {r.missingDataTasks.slice(0, 5).map((t) => (
                    <li key={t.uuid} className="text-slate-600 dark:text-slate-400">
                      {t.title}
                      <span className="ml-2 text-xs text-amber-500">
                        {!t.estimatedTotalMinutes && !t.dueDate
                          ? '— no estimate, no due date'
                          : !t.estimatedTotalMinutes
                            ? '— no estimate'
                            : '— no due date'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        );
      })}

      {/* Action items section */}
      <Card className="p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
          💡 Action items for today:
        </h2>
        <ul className="mt-2 space-y-1 text-sm text-slate-600 dark:text-slate-400">
          {overdueCount > 0 && (
            <li className="text-red-600 dark:text-red-400">🔴 {overdueCount} overdue task(s) — need timeline update</li>
          )}
          {reports.filter((r) => r.totalMinutes > 0 && r.totalMinutes < 300).map((r) => (
            <li key={r.user.uuid} className="text-amber-600 dark:text-amber-400">
              ⏳ {r.user.firstName}: Only {formatDuration(r.totalMinutes)} logged {dayName} — please clarify
            </li>
          ))}
          {overdueCount === 0 && reports.every((r) => r.totalMinutes === 0 || r.totalMinutes >= 300) && (
            <li className="text-green-600 dark:text-green-400">✅ No critical action items detected.</li>
          )}
        </ul>
        <div className="mt-3 text-xs text-slate-400 dark:text-slate-500">
          ⏱️ Report generated at {new Date().toLocaleString()} — local time
        </div>
      </Card>
    </div>
  );
}

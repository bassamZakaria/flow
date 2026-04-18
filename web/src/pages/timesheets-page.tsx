import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Clock } from 'lucide-react';
import { apiClient } from '@/core/api/client';
import { timeTrackingApi, EstimateVsActualItem } from '@/core/api/endpoints/time-tracking.api';
import { useUsers } from '@/core/hooks/use-users';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import { useWorkspaces } from '@/core/hooks/use-workspaces';
import { Card } from '@/ui/primitives/card';
import { Input, Select } from '@/ui/primitives/input';
import { Avatar } from '@/ui/components/shared/avatar';
import { Skeleton } from '@/ui/components/shared/skeleton';
import { formatDuration } from '@/core/utils/formatters';
import { TimeEntry, User } from '@/core/types/domain';

type Tab = 'entries' | 'estimates';

export function TimesheetsPage() {
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];

  const { data: wsData } = useWorkspaces();
  const ws = wsData?.items?.[0];
  const { data: projectsData } = useProjectsForWorkspace(ws?.uuid);
  const projects = projectsData?.items ?? [];

  const [tab, setTab] = useState<Tab>('entries');
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedUser, setSelectedUser] = useState('');
  const [selectedProject, setSelectedProject] = useState('');

  // ----------- Time Entries tab -----------
  const { data: entriesData, isLoading } = useQuery({
    queryKey: ['timesheets', dateFrom, dateTo, selectedUser],
    queryFn: () =>
      apiClient.get<{ items: TimeEntry[]; meta: unknown }>('/time-entries', {
        from: new Date(dateFrom).toISOString(),
        to: new Date(dateTo + 'T23:59:59').toISOString(),
        ...(selectedUser ? { userUuid: selectedUser } : {}),
        pageSize: 100,
      }),
    enabled: tab === 'entries',
  });
  const entries = entriesData?.items ?? [];

  const byUser = useMemo(() => {
    const map = new Map<number, { user: User | null; entries: TimeEntry[]; total: number }>();
    for (const e of entries) {
      const uid = e.userId;
      if (!map.has(uid)) {
        const u = users.find((x) => x.id === uid) ?? null;
        map.set(uid, { user: u, entries: [], total: 0 });
      }
      const row = map.get(uid)!;
      row.entries.push(e);
      row.total += e.durationMinutes ?? 0;
    }
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [entries, users]);

  const grandTotal = byUser.reduce((s, r) => s + r.total, 0);

  // ----------- Estimates vs Actuals tab -----------
  const { data: evaData, isLoading: evaLoading } = useQuery({
    queryKey: ['estimates-vs-actuals', selectedProject, dateFrom, dateTo],
    queryFn: () =>
      timeTrackingApi.estimatesVsActuals({
        ...(selectedProject ? { projectUuid: selectedProject } : {}),
        from: new Date(dateFrom).toISOString(),
        to: new Date(dateTo + 'T23:59:59').toISOString(),
      }),
    enabled: tab === 'estimates',
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-500/10 text-brand-400">
            <Clock size={20} />
          </div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Timesheets</h1>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
        <button
          onClick={() => setTab('entries')}
          className={`flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'entries'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'
          }`}
        >
          <Clock size={14} /> <span className="whitespace-nowrap">Time Entries</span>
        </button>
        <button
          onClick={() => setTab('estimates')}
          className={`flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'estimates'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'
          }`}
        >
          <BarChart3 size={14} /> <span className="whitespace-nowrap">Estimates vs Actuals</span>
        </button>
      </div>

      {tab === 'entries' && (
        <>
          {/* Filters */}
          <Card className="flex flex-wrap items-end gap-4 p-4">
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">From</label>
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full sm:w-40" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">To</label>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full sm:w-40" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">User</label>
              <Select value={selectedUser} onChange={(e) => setSelectedUser(e.target.value)} className="w-full sm:w-48">
                <option value="">All users</option>
                {users.map((u) => (
                  <option key={u.uuid} value={u.uuid}>{u.firstName} {u.lastName}</option>
                ))}
              </Select>
            </div>
            <div className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Total: {formatDuration(grandTotal)}
            </div>
          </Card>

          {isLoading && (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20 rounded-lg" />)}
            </div>
          )}

          {byUser.map((row) => (
            <Card key={row.user?.uuid ?? 'unknown'} className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Avatar name={row.user ? `${row.user.firstName} ${row.user.lastName}` : 'Unknown'} />
                  <div>
                    <div className="font-medium text-slate-900 dark:text-white">
                      {row.user ? `${row.user.firstName} ${row.user.lastName}` : 'Unknown user'}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{row.user?.email}</div>
                  </div>
                </div>
                <div className="text-lg font-semibold text-brand-500">{formatDuration(row.total)}</div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-1.5 pr-3">Task</th>
                      <th className="py-1.5 pr-3">Description</th>
                      <th className="py-1.5 pr-3">Date</th>
                      <th className="py-1.5 pr-3">Duration</th>
                      <th className="py-1.5">Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {row.entries.map((e) => (
                      <tr key={e.uuid} className="border-t border-slate-100 dark:border-slate-700">
                        <td className="py-1.5 pr-3 text-slate-700 dark:text-slate-300 max-w-[200px] truncate">
                          {e.task ? `${e.task.title}` : `Task #${e.taskId}`}
                        </td>
                        <td className="py-1.5 pr-3 text-slate-500 dark:text-slate-400">{e.description || '—'}</td>
                        <td className="py-1.5 pr-3 text-slate-500 dark:text-slate-400">
                          {new Date(e.startTime).toLocaleDateString()}
                        </td>
                        <td className="py-1.5 pr-3 font-medium text-slate-700 dark:text-slate-300">
                          {formatDuration(e.durationMinutes)}
                        </td>
                        <td className="py-1.5 text-xs text-slate-400">{e.isManual ? 'Manual' : 'Timer'}</td>
                      </tr>
                    ))}
                    {row.entries.length === 0 && (
                      <tr><td colSpan={5} className="py-4 text-center text-sm text-slate-500">No entries</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}

          {!isLoading && byUser.length === 0 && (
            <Card className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No time entries in this period.
            </Card>
          )}
        </>
      )}

      {tab === 'estimates' && (
        <>
          {/* Filters */}
          <Card className="flex flex-wrap items-end gap-4 p-4">
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">From</label>
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full sm:w-40" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">To</label>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full sm:w-40" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Project</label>
              <Select value={selectedProject} onChange={(e) => setSelectedProject(e.target.value)} className="w-full sm:w-48">
                <option value="">All projects</option>
                {projects.map((p) => (
                  <option key={p.uuid} value={p.uuid}>{p.name}</option>
                ))}
              </Select>
            </div>
          </Card>

          {evaLoading && (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
            </div>
          )}

          {evaData && (
            <>
              {/* Summary cards */}
              <div className="grid gap-4 sm:grid-cols-4">
                <SummaryCard label="Total Estimated" value={formatDuration(evaData.totals.estimatedMinutes)} />
                <SummaryCard label="Total Actual" value={formatDuration(evaData.totals.actualMinutes)} />
                <SummaryCard
                  label="Variance"
                  value={formatDuration(Math.abs(evaData.totals.variance))}
                  prefix={evaData.totals.variance > 0 ? '+' : evaData.totals.variance < 0 ? '-' : ''}
                  tone={evaData.totals.variance > 0 ? 'over' : evaData.totals.variance < 0 ? 'under' : 'neutral'}
                />
                <SummaryCard
                  label="Accuracy"
                  value={evaData.totals.variancePercent != null ? `${Math.abs(evaData.totals.variancePercent)}%` : '—'}
                  prefix={evaData.totals.variancePercent != null && evaData.totals.variancePercent > 0 ? '+' : evaData.totals.variancePercent != null && evaData.totals.variancePercent < 0 ? '' : ''}
                  tone={(evaData.totals.variancePercent ?? 0) > 10 ? 'over' : (evaData.totals.variancePercent ?? 0) < -10 ? 'under' : 'neutral'}
                />
              </div>

              {/* Per-task table */}
              <Card className="overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">Task</th>
                      <th className="px-4 py-2.5 text-right">Estimated</th>
                      <th className="px-4 py-2.5 text-right">Actual</th>
                      <th className="px-4 py-2.5 text-right">Variance</th>
                      <th className="px-4 py-2.5">Accuracy</th>
                    </tr>
                  </thead>
                  <tbody>
                    {evaData.items.map((item) => (
                      <EstimateRow key={item.taskUuid} item={item} />
                    ))}
                    {evaData.items.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                          No tasks with estimates found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}

function SummaryCard({ label, value, prefix, tone }: { label: string; value: string; prefix?: string; tone?: 'over' | 'under' | 'neutral' }) {
  const colorMap = {
    over: 'text-red-600 dark:text-red-400',
    under: 'text-green-600 dark:text-green-400',
    neutral: 'text-slate-900 dark:text-white',
  };
  return (
    <Card className="p-4">
      <div className="text-xs font-medium uppercase text-slate-500 dark:text-slate-400">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${colorMap[tone ?? 'neutral']}`}>
        {prefix}{value}
      </div>
    </Card>
  );
}

function EstimateRow({ item }: { item: EstimateVsActualItem }) {
  const pct = item.variancePercent;
  const isOver = item.variance > 0;
  const isUnder = item.variance < 0;

  const barWidth = item.estimatedMinutes > 0
    ? Math.min(100, Math.round((item.actualMinutes / item.estimatedMinutes) * 100))
    : 0;

  return (
    <tr className="border-t border-slate-100 dark:border-slate-700">
      <td className="px-4 py-2.5">
        <div className="font-medium text-slate-900 dark:text-white">{item.taskTitle}</div>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          {item.projectKey}-{item.taskNumber}
        </div>
      </td>
      <td className="px-4 py-2.5 text-right font-mono text-slate-700 dark:text-slate-300">
        {formatDuration(item.estimatedMinutes)}
      </td>
      <td className="px-4 py-2.5 text-right font-mono text-slate-700 dark:text-slate-300">
        {formatDuration(item.actualMinutes)}
      </td>
      <td className={`px-4 py-2.5 text-right font-mono ${isOver ? 'text-red-600 dark:text-red-400' : isUnder ? 'text-green-600 dark:text-green-400' : 'text-slate-500'}`}>
        {isOver ? '+' : ''}{formatDuration(Math.abs(item.variance))}
      </td>
      <td className="px-4 py-2.5">
        <div className="flex items-center gap-2">
          <div className="h-2 w-24 rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              className={`h-full rounded-full transition-all ${
                barWidth > 100 ? 'bg-red-500' : barWidth > 80 ? 'bg-amber-500' : 'bg-green-500'
              }`}
              style={{ width: `${Math.min(barWidth, 100)}%` }}
            />
          </div>
          <span className={`text-xs font-medium ${isOver ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`}>
            {pct != null ? `${pct > 0 ? '+' : ''}${pct}%` : '—'}
          </span>
        </div>
      </td>
    </tr>
  );
}

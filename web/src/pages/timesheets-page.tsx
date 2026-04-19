import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Timer,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { apiClient } from '@/core/api/client';
import {
  EstimateVsActualItem,
  timeTrackingApi,
  TimesheetMember,
} from '@/core/api/endpoints/time-tracking.api';
import { useUsers } from '@/core/hooks/use-users';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import { useWorkspaces } from '@/core/hooks/use-workspaces';
import { useTimesheetWeekly, useDeleteTimeEntry } from '@/core/hooks/use-timer';
import { useAuth } from '@/core/hooks/use-auth';
import { Card } from '@/ui/primitives/card';
import { Button } from '@/ui/primitives/button';
import { Input, Select } from '@/ui/primitives/input';
import { Avatar } from '@/ui/components/shared/avatar';
import { Skeleton } from '@/ui/components/shared/skeleton';
import { formatDuration } from '@/core/utils/formatters';
import { TimeEntry, User } from '@/core/types/domain';

type Tab = 'timesheet' | 'entries' | 'estimates';
type TimesheetView = 'me' | 'all';

function getMonday(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatWeekRange(weekStart: string): string {
  const start = new Date(weekStart + 'T00:00:00');
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  return `${start.toLocaleDateString(undefined, opts)} — ${end.toLocaleDateString(undefined, opts)}, ${end.getFullYear()}`;
}

function formatDayHeader(dateStr: string): { dayName: string; dayNum: string } {
  const d = new Date(dateStr + 'T00:00:00');
  return {
    dayName: d.toLocaleDateString(undefined, { weekday: 'short' }).toUpperCase(),
    dayNum: d.toLocaleDateString(undefined, { day: 'numeric' }),
  };
}

function isToday(dateStr: string): boolean {
  return dateStr === new Date().toISOString().slice(0, 10);
}

function formatHours(minutes: number): string {
  if (!minutes) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function TimesheetsPage() {
  const { user: authUser } = useAuth();
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];

  const { data: wsData } = useWorkspaces();
  const ws = wsData?.items?.[0];
  const { data: projectsData } = useProjectsForWorkspace(ws?.uuid);
  const projects = projectsData?.items ?? [];

  const [tab, setTab] = useState<Tab>('timesheet');
  const [timesheetView, setTimesheetView] = useState<TimesheetView>('all');

  // Week navigation
  const [weekDate, setWeekDate] = useState(() => getMonday(new Date()));
  const weekStart = weekDate.toISOString().slice(0, 10);

  const goToPrevWeek = () => {
    const d = new Date(weekDate);
    d.setDate(d.getDate() - 7);
    setWeekDate(d);
  };
  const goToNextWeek = () => {
    const d = new Date(weekDate);
    d.setDate(d.getDate() + 7);
    setWeekDate(d);
  };
  const goToThisWeek = () => setWeekDate(getMonday(new Date()));

  const currentUserUuid = timesheetView === 'me' ? (authUser as any)?.uuid : undefined;
  const { data: tsData, isLoading: tsLoading } = useTimesheetWeekly(weekStart, currentUserUuid);

  // ----------- Time Entries (legacy) tab -----------
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedUser, setSelectedUser] = useState('');
  const [selectedProject, setSelectedProject] = useState('');

  const { data: entriesData, isLoading: entriesLoading } = useQuery({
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
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-500/10 text-brand-400">
            <Clock size={20} />
          </div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Timesheets</h1>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
        {([
          { key: 'timesheet' as const, icon: Calendar, label: 'Timesheet' },
          { key: 'entries' as const, icon: Clock, label: 'Time Entries' },
          { key: 'estimates' as const, icon: BarChart3, label: 'Estimates vs Actuals' },
        ]).map(({ key, icon: Icon, label }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors ${
              tab === key
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'
            }`}
          >
            <Icon size={14} /> <span className="whitespace-nowrap">{label}</span>
          </button>
        ))}
      </div>

      {/* ==================== TIMESHEET TAB ==================== */}
      {tab === 'timesheet' && (
        <>
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-3">
            {/* View toggle */}
            <div className="flex rounded-md border border-slate-200 dark:border-slate-700">
              <button
                onClick={() => setTimesheetView('all')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
                  timesheetView === 'all'
                    ? 'bg-brand-500 text-white'
                    : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
                aria-label="All members"
              >
                <UserIcon size={12} /> All Members
              </button>
              <button
                onClick={() => setTimesheetView('me')}
                className={`flex items-center gap-1.5 border-l border-slate-200 px-3 py-1.5 text-xs font-medium transition-colors dark:border-slate-700 ${
                  timesheetView === 'me'
                    ? 'bg-brand-500 text-white'
                    : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
                aria-label="My timesheet"
              >
                <Timer size={12} /> My Timesheet
              </button>
            </div>

            {/* Week navigation */}
            <div className="ml-auto flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={goToPrevWeek} aria-label="Previous week">
                <ChevronLeft size={16} />
              </Button>
              <button
                onClick={goToThisWeek}
                className="whitespace-nowrap rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                This Week
              </button>
              <Button variant="ghost" size="sm" onClick={goToNextWeek} aria-label="Next week">
                <ChevronRight size={16} />
              </Button>
              <span className="ml-1 text-sm font-medium text-slate-700 dark:text-slate-300">
                {formatWeekRange(weekStart)}
              </span>
            </div>
          </div>

          {/* Summary cards */}
          {tsData && (
            <div className="grid grid-cols-3 gap-4">
              <Card className="p-4">
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Tracked
                </div>
                <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  {formatHours(tsData.grandTotal)}
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  {tsData.members.length} member{tsData.members.length !== 1 ? 's' : ''}
                </div>
              </Card>
              <Card className="p-4">
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Daily Average
                </div>
                <div className="mt-1 text-2xl font-bold text-brand-500">
                  {formatHours(tsData.members.length > 0 ? Math.round(tsData.grandTotal / 7) : 0)}
                </div>
                <div className="mt-1 text-xs text-slate-400">per day</div>
              </Card>
              <Card className="p-4">
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Avg / Member
                </div>
                <div className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                  {formatHours(tsData.members.length > 0 ? Math.round(tsData.grandTotal / tsData.members.length) : 0)}
                </div>
                <div className="mt-1 text-xs text-slate-400">this week</div>
              </Card>
            </div>
          )}

          {/* Weekly grid */}
          {tsLoading && (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-lg" />)}
            </div>
          )}

          {tsData && (
            <Card className="overflow-hidden">
              {/* Header row with day columns */}
              <div className="grid border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                style={{ gridTemplateColumns: '1fr repeat(7, 80px) 90px' }}
              >
                <div className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Member
                </div>
                {tsData.days.map((day) => {
                  const { dayName, dayNum } = formatDayHeader(day);
                  const today = isToday(day);
                  return (
                    <div
                      key={day}
                      className={`flex flex-col items-center justify-center py-3 text-center ${
                        today ? 'bg-brand-500/5' : ''
                      }`}
                    >
                      <span className={`text-[10px] font-semibold tracking-wider ${
                        today ? 'text-brand-500' : 'text-slate-400 dark:text-slate-500'
                      }`}>
                        {dayName}
                      </span>
                      <span className={`text-sm font-bold ${
                        today ? 'text-brand-500' : 'text-slate-700 dark:text-slate-300'
                      }`}>
                        {dayNum}
                      </span>
                    </div>
                  );
                })}
                <div className="flex items-center justify-center py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total
                </div>
              </div>

              {/* Member rows */}
              {tsData.members.map((member) => (
                <TimesheetMemberRow key={member.userId} member={member} days={tsData.days} />
              ))}

              {/* Totals row */}
              <div
                className="grid border-t-2 border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                style={{ gridTemplateColumns: '1fr repeat(7, 80px) 90px' }}
              >
                <div className="px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Daily Total
                </div>
                {tsData.days.map((day) => (
                  <div
                    key={day}
                    className={`flex items-center justify-center py-3 text-sm font-semibold ${
                      isToday(day) ? 'bg-brand-500/5 text-brand-500' : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {formatHours(tsData.dailyTotals[day])}
                  </div>
                ))}
                <div className="flex items-center justify-center py-3 text-sm font-bold text-brand-500">
                  {formatHours(tsData.grandTotal)}
                </div>
              </div>

              {/* Empty state */}
              {tsData.members.length === 0 && (
                <div className="px-4 py-16 text-center">
                  <Clock size={40} className="mx-auto mb-3 text-slate-300 dark:text-slate-600" />
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                    No time entries this week
                  </p>
                  <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                    Start a timer or add manual entries to see them here
                  </p>
                </div>
              )}
            </Card>
          )}
        </>
      )}

      {/* ==================== ENTRIES TAB (legacy) ==================== */}
      {tab === 'entries' && (
        <>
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

          {entriesLoading && (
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

          {!entriesLoading && byUser.length === 0 && (
            <Card className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No time entries in this period.
            </Card>
          )}
        </>
      )}

      {/* ==================== ESTIMATES TAB ==================== */}
      {tab === 'estimates' && (
        <>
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

// ----------- Timesheet Member Row (expandable) -----------

function TimesheetMemberRow({ member, days }: { member: TimesheetMember; days: string[] }) {
  const [expanded, setExpanded] = useState(false);
  const deleteEntry = useDeleteTimeEntry();

  const entriesByDay = useMemo(() => {
    const map: Record<string, typeof member.entries> = {};
    for (const d of days) map[d] = [];
    for (const e of member.entries) {
      if (map[e.date]) map[e.date].push(e);
    }
    return map;
  }, [member.entries, days]);

  return (
    <>
      {/* Main row */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="grid w-full border-b border-slate-100 text-left transition-colors hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50"
        style={{ gridTemplateColumns: '1fr repeat(7, 80px) 90px' }}
        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${member.firstName} ${member.lastName}`}
      >
        <div className="flex items-center gap-3 px-4 py-3">
          <ChevronDown
            size={14}
            className={`shrink-0 text-slate-400 transition-transform ${expanded ? '' : '-rotate-90'}`}
          />
          <Avatar name={`${member.firstName} ${member.lastName}`} size="sm" />
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
              {member.firstName} {member.lastName}
            </div>
            <div className="truncate text-xs text-slate-400">{member.email}</div>
          </div>
        </div>
        {days.map((day) => {
          const mins = member.daily[day] ?? 0;
          return (
            <div
              key={day}
              className={`flex items-center justify-center py-3 text-sm ${
                isToday(day) ? 'bg-brand-500/5' : ''
              } ${mins > 0 ? 'font-medium text-slate-700 dark:text-slate-300' : 'text-slate-300 dark:text-slate-600'}`}
            >
              {mins > 0 ? formatHours(mins) : '—'}
            </div>
          );
        })}
        <div className="flex items-center justify-center py-3 text-sm font-semibold text-brand-500">
          {formatHours(member.total)}
        </div>
      </button>

      {/* Expanded entries */}
      {expanded && (
        <div className="border-b border-slate-100 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800/30">
          {member.entries.length === 0 ? (
            <div className="px-4 py-4 text-center text-xs text-slate-400">No entries</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-700">
              {member.entries.map((entry) => (
                <div
                  key={entry.uuid}
                  className="grid items-center px-4 py-2"
                  style={{ gridTemplateColumns: '1fr repeat(7, 80px) 90px' }}
                >
                  <div className="flex items-center gap-2 pl-9">
                    <FileText size={12} className="shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-300">
                        {entry.projectKey && entry.taskNumber
                          ? `${entry.projectKey}-${entry.taskNumber} `
                          : ''}
                        {entry.taskTitle}
                      </span>
                      {entry.description && (
                        <span className="ml-2 text-xs text-slate-400">{entry.description}</span>
                      )}
                    </div>
                    <span className={`ml-1 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      entry.isManual
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                        : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                    }`}>
                      {entry.isManual ? 'Manual' : 'Timer'}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteEntry.mutate(entry.uuid);
                      }}
                      disabled={deleteEntry.isPending}
                      className="ml-1 shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20 dark:hover:text-red-400"
                      aria-label="Delete entry"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                  {days.map((day) => (
                    <div key={day} className={`flex items-center justify-center text-xs ${
                      isToday(day) ? 'bg-brand-500/5' : ''
                    }`}>
                      {entry.date === day ? (
                        <span className="font-medium text-slate-600 dark:text-slate-400">
                          {formatHours(entry.durationMinutes)}
                        </span>
                      ) : null}
                    </div>
                  ))}
                  <div className="flex items-center justify-center text-xs font-medium text-slate-500">
                    {formatHours(entry.durationMinutes)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}

// ----------- Shared sub-components -----------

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

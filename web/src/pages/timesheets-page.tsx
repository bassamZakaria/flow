import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Icon, type IconName } from '@/ui/atoms';
import { PageHeader } from '@/ui/layouts/page-header';
import { apiClient } from '@/core/api/client';
import {
  EstimateVsActualItem,
  timeTrackingApi,
  TimesheetMember,
} from '@/core/api/endpoints/time-tracking.api';
import { useUsers } from '@/core/hooks/use-users';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useTimesheetWeekly, useDeleteTimeEntry, useCreateManualEntry } from '@/core/hooks/use-timer';
import { useAuth } from '@/core/hooks/use-auth';
import { useTasksForProject } from '@/core/hooks/use-tasks';
import { Card, Button, Dialog, Select, Textarea, Avatar, Skeleton } from '@/ui/primitives';
import { DateField, FieldRow } from '@/ui/composites/shared/form-fields';
import { formatDuration } from '@/core/utils/formatters';
import { TimeEntry, User } from '@/core/types/domain';

type Tab = 'timesheet' | 'entries' | 'estimates' | 'reports';
type TimesheetView = 'me' | 'all';
type ReportGroupBy = 'task' | 'user' | 'day';

interface ReportSummaryRow {
  key: string;
  label: string;
  totalMinutes: number;
}

interface ReportSummaryResponse {
  items: ReportSummaryRow[];
  totalMinutes: number;
}

function getMonday(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Local `YYYY-MM-DD` — never toISOString(), which shifts the date to UTC and
 *  turns a local Monday into Sunday for users east of UTC. */
function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Local `YYYY-MM-DDTHH:mm` for a `<input type="datetime-local">` value. */
function toLocalDateTimeValue(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${toLocalDateKey(date)}T${hh}:${mm}`;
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

  const { workspace: ws } = useCurrentWorkspace();
  const { data: projectsData } = useProjectsForWorkspace(ws?.uuid);
  const projects = projectsData?.items ?? [];

  const [tab, setTab] = useState<Tab>('timesheet');
  const [timesheetView, setTimesheetView] = useState<TimesheetView>('all');

  // Week navigation
  const [weekDate, setWeekDate] = useState(() => getMonday(new Date()));
  const weekStart = toLocalDateKey(weekDate);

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

  // ----------- Reports tab (summary grouped by task/user/day) -----------
  const [reportGroupBy, setReportGroupBy] = useState<ReportGroupBy>('user');
  const { data: reportData, isLoading: reportLoading } = useQuery({
    queryKey: ['report-summary', dateFrom, dateTo, reportGroupBy],
    queryFn: () =>
      apiClient.get<ReportSummaryResponse>('/time-entries/reports/summary', {
        from: new Date(dateFrom).toISOString(),
        to: new Date(dateTo + 'T23:59:59').toISOString(),
        groupBy: reportGroupBy,
      }),
    enabled: tab === 'reports',
  });

  // ----------- Log-time dialog (manual entry create UI) -----------
  const [logTimeOpen, setLogTimeOpen] = useState(false);
  const createManual = useCreateManualEntry();

  // Responsive hint for the week grid
  const [isNarrow, setIsNarrow] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 800 : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsNarrow(window.innerWidth < 800);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader breadcrumbs={[{ label: 'Timesheets' }]} />

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
        {([
          { key: 'timesheet' as const, icon: 'Calendar' as IconName, label: 'Timesheet' },
          { key: 'entries' as const, icon: 'Clock' as IconName, label: 'Time Entries' },
          { key: 'estimates' as const, icon: 'BarChart3' as IconName, label: 'Estimates vs Actuals' },
          { key: 'reports' as const, icon: 'FileText' as IconName, label: 'Reports' },
        ]).map(({ key, icon, label }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            data-cy={`timesheet-tab-${key}`}
            className={`flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === key
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'
            }`}
          >
            <Icon name={icon} size="sm" /> <span>{label}</span>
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
                <Icon name="User" size={12} /> All Members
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
                <Icon name="Timer" size={12} /> My Timesheet
              </button>
            </div>

            <Button
              size="sm"
              onClick={() => setLogTimeOpen(true)}
              data-cy="log-time-button"
              className="whitespace-nowrap shrink-0"
              aria-label="Log time manually"
            >
              <Icon name="Plus" size={14} /> Log time
            </Button>

            {/* Week navigation */}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Button variant="ghost" size="sm" onClick={goToPrevWeek} aria-label="Previous week" className="whitespace-nowrap shrink-0">
                <Icon name="ChevronLeft" size={16} />
              </Button>
              <button
                onClick={goToThisWeek}
                className="whitespace-nowrap shrink-0 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                This Week
              </button>
              <Button variant="ghost" size="sm" onClick={goToNextWeek} aria-label="Next week" className="whitespace-nowrap shrink-0">
                <Icon name="ChevronRight" size={16} />
              </Button>
              <span className="ml-1 truncate text-sm font-medium text-slate-700 dark:text-slate-300">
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
                <div className="mt-1 text-xs text-slate-400 dark:text-slate-500">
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
                <div className="mt-1 text-xs text-slate-400 dark:text-slate-500">per day</div>
              </Card>
              <Card className="p-4">
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Avg / Member
                </div>
                <div className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                  {formatHours(tsData.members.length > 0 ? Math.round(tsData.grandTotal / tsData.members.length) : 0)}
                </div>
                <div className="mt-1 text-xs text-slate-400 dark:text-slate-500">this week</div>
              </Card>
            </div>
          )}

          {/* Weekly grid */}
          {tsLoading && (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-lg" />)}
            </div>
          )}

          {tsData && isNarrow && (
            <div className="text-xs text-slate-500 dark:text-slate-400" aria-hidden="true">
              ← scroll →
            </div>
          )}

          {tsData && (
            <Card className="overflow-x-auto">
              <div className="min-w-[800px]">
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
                      <span className={`text-xs font-semibold tracking-wider ${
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
                  <Icon name="Clock" size={40} className="mx-auto mb-3 text-slate-300 dark:text-slate-600" />
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                    No time entries this week
                  </p>
                  <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                    Start a timer or add manual entries to see them here
                  </p>
                </div>
              )}
              </div>
            </Card>
          )}
        </>
      )}

      {/* ==================== ENTRIES TAB (legacy) ==================== */}
      {tab === 'entries' && (
        <>
          <Card className="flex flex-wrap items-end gap-4 p-4">
            <div className="w-full sm:w-40">
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">From</label>
              <FieldRow>
                <DateField
                  value={dateFrom}
                  onChange={(next) => setDateFrom(next ?? '')}
                  placeholder="From"
                  ariaLabel="From date"
                />
              </FieldRow>
            </div>
            <div className="w-full sm:w-40">
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">To</label>
              <FieldRow>
                <DateField
                  value={dateTo}
                  onChange={(next) => setDateTo(next ?? '')}
                  placeholder="To"
                  ariaLabel="To date"
                />
              </FieldRow>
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
                        <td className="py-1.5 text-xs text-slate-400 dark:text-slate-500">{e.isManual ? 'Manual' : 'Timer'}</td>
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
            <div className="w-full sm:w-40">
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">From</label>
              <FieldRow>
                <DateField
                  value={dateFrom}
                  onChange={(next) => setDateFrom(next ?? '')}
                  placeholder="From"
                  ariaLabel="From date"
                />
              </FieldRow>
            </div>
            <div className="w-full sm:w-40">
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">To</label>
              <FieldRow>
                <DateField
                  value={dateTo}
                  onChange={(next) => setDateTo(next ?? '')}
                  placeholder="To"
                  ariaLabel="To date"
                />
              </FieldRow>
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

      {/* ==================== REPORTS TAB ==================== */}
      {tab === 'reports' && (
        <>
          <Card className="flex flex-wrap items-end gap-4 p-4">
            <div className="w-full sm:w-40">
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">From</label>
              <FieldRow>
                <DateField
                  value={dateFrom}
                  onChange={(next) => setDateFrom(next ?? '')}
                  placeholder="From"
                  ariaLabel="From date"
                />
              </FieldRow>
            </div>
            <div className="w-full sm:w-40">
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">To</label>
              <FieldRow>
                <DateField
                  value={dateTo}
                  onChange={(next) => setDateTo(next ?? '')}
                  placeholder="To"
                  ariaLabel="To date"
                />
              </FieldRow>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Group by</label>
              <Select
                value={reportGroupBy}
                onChange={(e) => setReportGroupBy(e.target.value as ReportGroupBy)}
                className="w-full sm:w-40"
                data-cy="reports-group-by"
              >
                <option value="user">User</option>
                <option value="task">Task</option>
                <option value="day">Day</option>
              </Select>
            </div>
          </Card>

          {reportLoading && (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
            </div>
          )}

          {reportData && (
            <Card className="overflow-hidden" data-cy="reports-summary">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">{reportGroupBy === 'user' ? 'User' : reportGroupBy === 'task' ? 'Task' : 'Day'}</th>
                    <th className="px-4 py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(reportData.items ?? []).map((row) => (
                    <tr key={row.key} className="border-t border-slate-100 dark:border-slate-700">
                      <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{row.label}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-700 dark:text-slate-300">
                        {formatDuration(row.totalMinutes)}
                      </td>
                    </tr>
                  ))}
                  {(reportData.items ?? []).length === 0 && (
                    <tr>
                      <td colSpan={2} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                        No time tracked in this range.
                      </td>
                    </tr>
                  )}
                </tbody>
                {(reportData.items ?? []).length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
                      <td className="px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-300">Total</td>
                      <td className="px-4 py-2.5 text-right font-mono text-sm font-bold text-brand-500">
                        {formatDuration(reportData.totalMinutes ?? 0)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </Card>
          )}
        </>
      )}

      {/* Log-time dialog */}
      <LogTimeDialog
        open={logTimeOpen}
        onOpenChange={setLogTimeOpen}
        projects={projects}
        defaultUserUuid={(authUser as { uuid?: string } | null)?.uuid}
        onSubmit={(body) => createManual.mutate(body, { onSuccess: () => setLogTimeOpen(false) })}
        isSubmitting={createManual.isPending}
      />
    </div>
  );
}

// ----------- Log Time dialog (manual entry create UI) -----------

interface LogTimeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projects: { uuid: string; name: string; key: string }[];
  defaultUserUuid?: string;
  onSubmit: (body: { taskUuid: string; userUuid: string; startTime: string; endTime: string; description?: string }) => void;
  isSubmitting: boolean;
}

function LogTimeDialog({ open, onOpenChange, projects, defaultUserUuid, onSubmit, isSubmitting }: LogTimeDialogProps) {
  const [projectUuid, setProjectUuid] = useState<string>('');
  const [taskUuid, setTaskUuid] = useState<string>('');
  const [startTime, setStartTime] = useState<string>(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - 60);
    return toLocalDateTimeValue(d);
  });
  const [endTime, setEndTime] = useState<string>(() => toLocalDateTimeValue(new Date()));
  const [description, setDescription] = useState<string>('');

  // Reset when dialog opens
  useEffect(() => {
    if (open) {
      setProjectUuid(projects[0]?.uuid ?? '');
      setTaskUuid('');
      setDescription('');
    }
  }, [open, projects]);

  const { data: projectTasksData } = useTasksForProject(projectUuid || undefined, { pageSize: 100 });
  const projectTasks = projectTasksData?.items ?? [];

  const canSubmit = Boolean(taskUuid && defaultUserUuid && startTime && endTime && new Date(endTime) > new Date(startTime));

  function handleSubmit() {
    if (!canSubmit || !defaultUserUuid) return;
    onSubmit({
      taskUuid,
      userUuid: defaultUserUuid,
      startTime: new Date(startTime).toISOString(),
      endTime: new Date(endTime).toISOString(),
      description: description.trim() || undefined,
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Log time"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!canSubmit || isSubmitting}
            data-cy="log-time-submit"
          >
            {isSubmitting ? 'Saving…' : 'Save entry'}
          </Button>
        </>
      }
    >
      <div className="space-y-3" data-cy="log-time-dialog">
        <div>
          <label htmlFor="log-time-project" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
            Project
          </label>
          <Select
            id="log-time-project"
            value={projectUuid}
            onChange={(e) => { setProjectUuid(e.target.value); setTaskUuid(''); }}
            data-cy="log-time-project"
          >
            <option value="">Select a project…</option>
            {projects.map((p) => (
              <option key={p.uuid} value={p.uuid}>{p.name}</option>
            ))}
          </Select>
        </div>

        <div>
          <label htmlFor="log-time-task" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
            Task
          </label>
          <Select
            id="log-time-task"
            value={taskUuid}
            onChange={(e) => setTaskUuid(e.target.value)}
            data-cy="log-time-task"
            disabled={!projectUuid}
          >
            <option value="">{projectUuid ? 'Select a task…' : 'Pick a project first'}</option>
            {projectTasks.map((t) => (
              <option key={t.uuid} value={t.uuid}>
                {t.taskNumber ? `#${t.taskNumber} ` : ''}{t.title}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="log-time-start" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
              Start time
            </label>
            <FieldRow>
              <input
                id="log-time-start"
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                data-cy="log-time-start"
                className="h-7 w-full border-0 bg-transparent text-xs font-medium text-slate-700 outline-none focus:ring-0 dark:text-slate-200"
              />
            </FieldRow>
          </div>
          <div>
            <label htmlFor="log-time-end" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
              End time
            </label>
            <FieldRow>
              <input
                id="log-time-end"
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                data-cy="log-time-end"
                min={startTime || undefined}
                className="h-7 w-full border-0 bg-transparent text-xs font-medium text-slate-700 outline-none focus:ring-0 dark:text-slate-200"
              />
            </FieldRow>
          </div>
        </div>

        <div>
          <label htmlFor="log-time-description" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
            Description (optional)
          </label>
          <Textarea
            id="log-time-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            data-cy="log-time-description"
            placeholder="What did you work on?"
            className="min-h-[72px]"
          />
        </div>

        {!defaultUserUuid && (
          <div className="text-xs text-red-600 dark:text-red-400">
            Can&apos;t log time — current user not available.
          </div>
        )}
        {startTime && endTime && new Date(endTime) <= new Date(startTime) && (
          <div className="text-xs text-red-600 dark:text-red-400">
            End time must be after start time.
          </div>
        )}
      </div>
    </Dialog>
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
          <Icon
            name="ChevronDown"
            size={14}
            className={`shrink-0 text-slate-400 transition-transform ${expanded ? '' : '-rotate-90'}`}
          />
          <Avatar name={`${member.firstName} ${member.lastName}`} size="sm" />
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
              {member.firstName} {member.lastName}
            </div>
            <div className="truncate text-xs text-slate-400 dark:text-slate-500">{member.email}</div>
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
            <div className="px-4 py-4 text-center text-xs text-slate-400 dark:text-slate-500">No entries</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-700">
              {member.entries.map((entry) => (
                <div
                  key={entry.uuid}
                  className="grid items-center px-4 py-2"
                  style={{ gridTemplateColumns: '1fr repeat(7, 80px) 90px' }}
                >
                  <div className="flex items-center gap-2 pl-9">
                    <Icon name="FileText" size={12} className="shrink-0 text-slate-400 dark:text-slate-500" />
                    <div className="min-w-0">
                      <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-300">
                        {entry.projectKey && entry.taskNumber
                          ? `${entry.projectKey}-${entry.taskNumber} `
                          : ''}
                        {entry.taskTitle}
                      </span>
                      {entry.description && (
                        <span className="ml-2 text-xs text-slate-400 dark:text-slate-500">{entry.description}</span>
                      )}
                    </div>
                    <span className={`ml-1 shrink-0 rounded px-1.5 py-0.5 text-xs font-medium ${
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
                      className="ml-1 shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20 dark:hover:text-red-400 dark:text-slate-500"
                      aria-label="Delete entry"
                    >
                      <Icon name="Trash2" size={12} />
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

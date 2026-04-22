import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock, CheckCircle2, ChevronDown, ChevronRight, Clock, History, NotebookPen, Sparkles } from 'lucide-react';
import { apiClient } from '@/core/api/client';
import { useAuth } from '@/core/hooks/use-auth';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useUsers } from '@/core/hooks/use-users';
import { Card } from '@/ui/primitives/card';
import { Button } from '@/ui/primitives/button';
import { Textarea } from '@/ui/primitives/input';
import { Avatar } from '@/ui/components/shared/avatar';
import { DateField } from '@/ui/components/shared/form-fields';
import { PageSpinner } from '@/ui/components/shared/spinner';
import { useToast } from '@/ui/components/shared/toast';
import { formatDuration } from '@/core/utils/formatters';

interface ManualEntryPayload {
  yesterday: string;
  today: string;
  blockers: string;
}

interface MemberData {
  user: { uuid: string; firstName: string; lastName: string; email: string };
  totalMinutes: number;
  entries: Array<{ taskTitle: string; taskNumber: number; projectKey: string; durationMinutes: number; description: string | null }>;
  activeTasks: Array<{ uuid: string; title: string; taskNumber: number; projectKey: string; status: string; priority: string; dueDate: string | null; estimatedMinutes: number }>;
  overdueTasks: Array<{ uuid: string; title: string; taskNumber: number; projectKey: string; dueDate: string }>;
  todayTasks: Array<{ uuid: string; title: string; taskNumber: number; projectKey: string; dueDate: string }>;
  missingDataTasks: Array<{ uuid: string; title: string; missing: string[] }>;
  manualEntry: ManualEntryPayload;
  suggestions: ManualEntryPayload;
}

interface StandupData {
  reportDate: string;
  dayName: string;
  fullDate: string;
  members: MemberData[];
  totalMinutes: number;
  totalMembers: number;
  totalOverdue: number;
  totalTasksCompleted: number;
}

interface HistoryItem {
  uuid: string;
  reportDate: string;
  generatedAt: string;
  totalMembers: number;
  totalMinutesLogged: number;
  totalOverdue: number;
}

export function StandupPage() {
  const { workspace: ws } = useCurrentWorkspace();
  const { user: authUser } = useAuth();
  const { data: usersData } = useUsers();
  const qc = useQueryClient();
  const { success, error } = useToast();

  const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [showHistory, setShowHistory] = useState(false);
  const [viewingReport, setViewingReport] = useState<string | null>(null);

  const localTimezone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
    } catch {
      return 'UTC';
    }
  }, []);

  // Current user — falls back to the first workspace user in dev (auth off)
  const currentUserUuid = authUser?.uuid ?? usersData?.items?.[0]?.uuid;

  const generateQuery = useQuery({
    queryKey: ['standup-generate', ws?.uuid, reportDate],
    queryFn: () =>
      apiClient.post<StandupData>(`/workspaces/${ws!.uuid}/standup/generate?date=${reportDate}`),
    enabled: !!ws && !viewingReport,
    staleTime: 0,
  });

  const { data: history } = useQuery({
    queryKey: ['standup-history', ws?.uuid],
    queryFn: () => apiClient.get<HistoryItem[]>(`/workspaces/${ws!.uuid}/standup/history`),
    enabled: !!ws,
  });

  const { data: savedReport } = useQuery({
    queryKey: ['standup-report', viewingReport],
    queryFn: () => apiClient.get<{ parsed: StandupData }>(`/standup/reports/${viewingReport}`),
    enabled: !!viewingReport,
  });

  const rawReport: StandupData | undefined = viewingReport ? savedReport?.parsed : generateQuery.data;

  // Older compiled API builds and pre-2026-04-22 saved reports do not include
  // manualEntry / suggestions per member. Normalize so the rest of the page
  // can access them without null checks.
  const report: StandupData | undefined = useMemo(() => {
    if (!rawReport) return undefined;
    return {
      ...rawReport,
      members: (rawReport.members ?? []).map((m) => ({
        ...m,
        manualEntry: m.manualEntry ?? { yesterday: '', today: '', blockers: '' },
        suggestions: m.suggestions ?? { yesterday: '', today: '', blockers: '' },
      })),
    };
  }, [rawReport]);

  // Regenerate when the auto-fetch completes (so history sees a fresh row)
  useEffect(() => {
    if (generateQuery.isSuccess) {
      void qc.invalidateQueries({ queryKey: ['standup-history'] });
    }
  }, [generateQuery.isSuccess, qc]);

  // My member slice drives the manual-entry composer
  const myMember = report?.members.find((m) => m.user.uuid === currentUserUuid);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualYesterday, setManualYesterday] = useState('');
  const [manualToday, setManualToday] = useState('');
  const [manualBlockers, setManualBlockers] = useState('');
  const [manualHydratedFor, setManualHydratedFor] = useState<string | null>(null);

  // Prefill once per (date, member) with saved entry if any, otherwise with suggestions
  useEffect(() => {
    if (!myMember || !ws) return;
    const key = `${ws.uuid}:${reportDate}:${myMember.user.uuid}`;
    if (manualHydratedFor === key) return;
    const src = myMember.manualEntry.yesterday || myMember.manualEntry.today || myMember.manualEntry.blockers
      ? myMember.manualEntry
      : myMember.suggestions;
    setManualYesterday(src.yesterday);
    setManualToday(src.today);
    setManualBlockers(src.blockers);
    setManualHydratedFor(key);
  }, [myMember, ws, reportDate, manualHydratedFor]);

  const manualSaveMut = useMutation({
    mutationFn: (body: ManualEntryPayload) => {
      if (!ws || !currentUserUuid) throw new Error('Workspace not ready');
      return apiClient.post(`/workspaces/${ws.uuid}/standup/manual`, {
        userUuid: currentUserUuid,
        reportDate,
        ...body,
      });
    },
    onSuccess: () => {
      success('Standup notes saved');
      void qc.invalidateQueries({ queryKey: ['standup-generate'], refetchType: 'all' });
    },
    onError: (err) => error((err as Error).message),
  });

  const applySuggestions = () => {
    if (!myMember) return;
    setManualYesterday(myMember.suggestions.yesterday);
    setManualToday(myMember.suggestions.today);
    setManualBlockers(myMember.suggestions.blockers);
  };

  if (!ws) return <PageSpinner label="Loading workspace…" />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Card className="p-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Daily Standup Summary</h1>
        <div className="mt-1 flex items-center gap-2 text-slate-500 dark:text-slate-400">
          <CalendarClock size={16} />
          <span>{report?.fullDate ?? new Date(reportDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>
        </div>

        <div className="mt-4 rounded-md border border-slate-200 dark:border-slate-700" data-cy="manual-entry-section">
          <button
            type="button"
            onClick={() => setManualOpen((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700/50"
            aria-expanded={manualOpen}
            aria-controls="manual-entry-panel"
            data-cy="manual-entry-toggle"
          >
            <span className="flex items-center gap-2">
              {manualOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <NotebookPen size={14} />
              My standup notes
            </span>
            {myMember?.manualEntry && (myMember.manualEntry.yesterday || myMember.manualEntry.today || myMember.manualEntry.blockers) && (
              <span className="truncate text-xs font-normal text-slate-400 dark:text-slate-500">Saved</span>
            )}
          </button>
          {manualOpen && (
            <div id="manual-entry-panel" className="space-y-3 border-t border-slate-200 p-3 dark:border-slate-700">
              {!myMember && generateQuery.isSuccess && (
                <div className="text-xs text-amber-600 dark:text-amber-400">
                  You're not a member of this workspace — nothing to pre-fill.
                </div>
              )}
              <div>
                <label htmlFor="manual-yesterday" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Yesterday</label>
                <Textarea
                  id="manual-yesterday"
                  data-cy="manual-yesterday"
                  value={manualYesterday}
                  onChange={(e) => setManualYesterday(e.target.value)}
                  placeholder="Auto-filled from time entries and completed tasks"
                  className="min-h-[72px]"
                />
              </div>
              <div>
                <label htmlFor="manual-today" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Today</label>
                <Textarea
                  id="manual-today"
                  data-cy="manual-today"
                  value={manualToday}
                  onChange={(e) => setManualToday(e.target.value)}
                  placeholder="Auto-filled from tasks due today and active assignments"
                  className="min-h-[72px]"
                />
              </div>
              <div>
                <label htmlFor="manual-blockers" className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Blockers</label>
                <Textarea
                  id="manual-blockers"
                  data-cy="manual-blockers"
                  value={manualBlockers}
                  onChange={(e) => setManualBlockers(e.target.value)}
                  placeholder="Auto-filled from overdue tasks"
                  className="min-h-[72px]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  data-cy="manual-save-button"
                  onClick={() => manualSaveMut.mutate({ yesterday: manualYesterday, today: manualToday, blockers: manualBlockers })}
                  disabled={manualSaveMut.isPending || !myMember}
                  className="whitespace-nowrap shrink-0"
                >
                  {manualSaveMut.isPending ? 'Saving…' : 'Save'}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={applySuggestions}
                  disabled={!myMember}
                  className="whitespace-nowrap shrink-0"
                >
                  <Sparkles size={12} /> Use suggestions
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Date</label>
            <DateField
              value={reportDate}
              onChange={(next) => {
                setReportDate(next ?? '');
                setViewingReport(null);
                setManualHydratedFor(null);
              }}
              placeholder="Report date"
              ariaLabel="Report date"
            />
          </div>
          <Button
            onClick={() => {
              setViewingReport(null);
              void qc.invalidateQueries({ queryKey: ['standup-generate', ws.uuid, reportDate] });
            }}
            disabled={generateQuery.isFetching}
            className="whitespace-nowrap shrink-0"
          >
            {generateQuery.isFetching ? 'Regenerating…' : 'Regenerate'}
          </Button>
          <Button variant="secondary" onClick={() => setShowHistory(!showHistory)} className="whitespace-nowrap shrink-0">
            <History size={14} /> {showHistory ? 'Hide' : 'Show'} History
          </Button>
        </div>
      </Card>

      {showHistory && (
        <Card className="p-4">
          <h3 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
            <History size={14} className="mr-1 inline" /> Report History
          </h3>
          {(history ?? []).length === 0 ? (
            <div className="text-sm text-slate-500 dark:text-slate-400">No saved reports yet.</div>
          ) : (
            <div className="space-y-1">
              {(history ?? []).map((h) => (
                <button
                  key={h.uuid}
                  onClick={() => { setViewingReport(h.uuid); setReportDate(h.reportDate); setManualHydratedFor(null); }}
                  className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 ${viewingReport === h.uuid ? 'bg-brand-500/10 text-brand-400' : 'text-slate-700 dark:text-slate-300'}`}
                >
                  <span>{h.reportDate}</span>
                  <span className="text-xs text-slate-400">
                    {h.totalMembers} members · {formatDuration(h.totalMinutesLogged)}
                    {h.totalOverdue > 0 && <span className="ml-1 text-red-500">· {h.totalOverdue} overdue</span>}
                  </span>
                </button>
              ))}
            </div>
          )}
        </Card>
      )}

      {generateQuery.isFetching && !report && <PageSpinner label="Generating standup…" />}

      {report && (
        <>
          <div className="text-sm text-slate-600 dark:text-slate-400">
            Total: {report.totalMembers} people logged {formatDuration(report.totalMinutes)} | {report.totalTasksCompleted} tasks done on {report.dayName}
            {report.totalOverdue > 0 && <span className="ml-2 text-red-500">| {report.totalOverdue} overdue</span>}
          </div>

          {report.members.map((m) => {
            const emoji = m.totalMinutes === 0 ? '⏳' : m.totalMinutes < 300 ? '⏳' : '✅';
            const suffix = m.totalMinutes > 0 && m.totalMinutes < 300 ? ' — under 5h' : '';

            return (
              <Card key={m.user.uuid} className="p-4">
                <div className="flex items-center gap-3">
                  <span className="text-lg">{emoji}</span>
                  <Avatar name={`${m.user.firstName} ${m.user.lastName}`} />
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{m.user.firstName} {m.user.lastName}</span>
                    <span className="ml-2 text-sm text-slate-500 dark:text-slate-400">
                      — <Clock size={12} className="inline" /> {formatDuration(m.totalMinutes)} {report.dayName}{suffix}
                    </span>
                  </div>
                </div>

                {m.entries.length > 0 && (
                  <div className="mt-3">
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      <Clock size={12} className="mr-1 inline" /> Logged Time — {report.dayName}:
                    </div>
                    <ul className="mt-1 space-y-1 text-sm">
                      {m.entries.map((e, i) => (
                        <li key={i} className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                          <span className="text-slate-400">{i + 1}.</span>
                          <span className="font-mono text-xs text-slate-500">{e.projectKey}-{e.taskNumber}</span>
                          <span>{e.taskTitle}</span>
                          <span className="text-xs text-slate-500">— {formatDuration(e.durationMinutes)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {m.entries.length === 0 && <div className="mt-2 text-sm text-slate-400 dark:text-slate-500">No records.</div>}

                {(m.manualEntry.yesterday || m.manualEntry.today || m.manualEntry.blockers) && (
                  <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/50">
                    <div className="mb-1 font-semibold text-slate-600 dark:text-slate-400">
                      <NotebookPen size={12} className="mr-1 inline" /> Notes
                    </div>
                    {m.manualEntry.yesterday && (
                      <div className="whitespace-pre-line"><span className="font-semibold">Yesterday:</span> {m.manualEntry.yesterday}</div>
                    )}
                    {m.manualEntry.today && (
                      <div className="whitespace-pre-line"><span className="font-semibold">Today:</span> {m.manualEntry.today}</div>
                    )}
                    {m.manualEntry.blockers && (
                      <div className="whitespace-pre-line text-red-600 dark:text-red-400"><span className="font-semibold">Blockers:</span> {m.manualEntry.blockers}</div>
                    )}
                  </div>
                )}

                {m.overdueTasks.length > 0 && (
                  <div className="mt-3">
                    <div className="flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400">
                      <AlertTriangle size={12} /> Overdue ({m.overdueTasks.length}):
                    </div>
                    <ul className="mt-1 space-y-0.5 text-sm">
                      {m.overdueTasks.map((t) => (
                        <li key={t.uuid} className="truncate text-slate-700 dark:text-slate-300">
                          🔴 <span className="font-mono text-xs text-slate-500">{t.projectKey}-{t.taskNumber}</span> {t.title}
                          <span className="ml-1 text-xs text-slate-400">Due {new Date(t.dueDate).toLocaleDateString()}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {m.todayTasks.length > 0 && (
                  <div className="mt-3">
                    <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">⚠️ At Risk — due today ({m.todayTasks.length}):</div>
                    <ul className="mt-1 space-y-0.5 text-sm">
                      {m.todayTasks.map((t) => (
                        <li key={t.uuid} className="truncate text-slate-700 dark:text-slate-300">
                          <span className="font-mono text-xs text-slate-500">{t.projectKey}-{t.taskNumber}</span> {t.title}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {m.missingDataTasks.length > 0 && (
                  <div className="mt-3">
                    <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">📋 Missing Estimate / Due Date ({m.missingDataTasks.length}):</div>
                    <ul className="mt-1 space-y-0.5 text-sm text-slate-600 dark:text-slate-400">
                      {m.missingDataTasks.slice(0, 10).map((t) => (
                        <li key={t.uuid} className="truncate">{t.title} — <span className="text-xs text-amber-500">{t.missing.join(', ')}</span></li>
                      ))}
                      {m.missingDataTasks.length > 10 && <li className="text-xs text-slate-400">…and {m.missingDataTasks.length - 10} more</li>}
                    </ul>
                  </div>
                )}
              </Card>
            );
          })}

          <Card className="p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">💡 Action items for today:</h2>
            <ul className="mt-2 space-y-1 text-sm text-slate-600 dark:text-slate-400">
              {report.totalOverdue > 0 && <li className="text-red-600 dark:text-red-400">🔴 {report.totalOverdue} overdue task(s) — need timeline update</li>}
              {report.members.filter((m) => m.totalMinutes > 0 && m.totalMinutes < 300).map((m) => (
                <li key={m.user.uuid} className="text-amber-600 dark:text-amber-400">⏳ {m.user.firstName}: Only {formatDuration(m.totalMinutes)} logged — please clarify</li>
              ))}
              {report.members.filter((m) => m.missingDataTasks.length > 0).slice(0, 5).map((m) => (
                <li key={m.user.uuid}>📋 {m.user.firstName}: {m.missingDataTasks.length} task(s) missing estimates/due dates</li>
              ))}
              {report.totalOverdue === 0 && report.members.every((m) => m.totalMinutes === 0 || m.totalMinutes >= 300) && report.members.every((m) => m.missingDataTasks.length === 0) && (
                <li className="text-green-600 dark:text-green-400"><CheckCircle2 size={14} className="mr-1 inline" /> No critical action items detected.</li>
              )}
            </ul>
            <div className="mt-3 text-xs text-slate-400 dark:text-slate-500">
              ⏱️ Report generated at {new Date().toLocaleString()} — All times shown in your local timezone ({localTimezone})
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

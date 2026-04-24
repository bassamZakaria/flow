import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarClock } from 'lucide-react';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import {
  useStandupGenerate,
  useStandupHistory,
  useStandupHistoryBatch,
  useStandupReport,
  normaliseStandup,
} from '@/core/hooks/use-standup';
import { StandupViewMode } from '@/core/types/standup';
import {
  copyToClipboard,
  downloadTextFile,
  loadHistoryOpen,
  loadViewPreference,
  saveHistoryOpen,
  saveViewPreference,
  stepWorkingDay,
  toMarkdownFile,
  toSlackMarkdown,
} from '@/core/utils/standup';
import { PageHeader } from '@/ui/layouts/page-header';
import { PageSpinner } from '@/ui/components/shared/spinner';
import { SkeletonCard } from '@/ui/components/shared/skeleton';
import { useToast } from '@/ui/components/shared/toast';
import { StandupCommandBar } from '@/ui/components/standup/command-bar';
import { StandupKpiStrip } from '@/ui/components/standup/kpi-strip';
import { StandupHistoryDrawer } from '@/ui/components/standup/history-drawer';
import { StandupActionItems } from '@/ui/components/standup/action-items';
import { StandupSquadSection } from '@/ui/components/standup/squad-section';
import { StandupThresholdSection } from '@/ui/components/standup/threshold-section';
import { StandupAsksSection } from '@/ui/components/standup/asks-section';
import { TeamView } from '@/ui/components/standup/views/team-view';
import { FocusView } from '@/ui/components/standup/views/focus-view';
import { BlockersView } from '@/ui/components/standup/views/blockers-view';
import { TimelineView } from '@/ui/components/standup/views/timeline-view';
import { CompareView } from '@/ui/components/standup/views/compare-view';

export function StandupPage() {
  const { workspace: ws } = useCurrentWorkspace();
  const qc = useQueryClient();
  const toast = useToast();

  const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [viewingReport, setViewingReport] = useState<string | null>(null);
  const [view, setView] = useState<StandupViewMode>(() => loadViewPreference());
  const [historyOpen, setHistoryOpen] = useState(() => loadHistoryOpen());

  useEffect(() => { saveViewPreference(view); }, [view]);
  useEffect(() => { saveHistoryOpen(historyOpen); }, [historyOpen]);

  const localTimezone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
    } catch {
      return 'UTC';
    }
  }, []);

  const generateQuery = useStandupGenerate(ws?.uuid, reportDate, !viewingReport);
  const { data: history } = useStandupHistory(ws?.uuid);
  const { data: savedReport } = useStandupReport(viewingReport);
  const { data: batchHistory } = useStandupHistoryBatch(ws?.uuid, 14);

  const rawReport = viewingReport ? savedReport?.parsed : generateQuery.data;
  const report = useMemo(() => normaliseStandup(rawReport), [rawReport]);

  const previousSummary = useMemo(() => {
    if (!batchHistory || !report) return undefined;
    return batchHistory.find((b) => b.reportDate < report.reportDate);
  }, [batchHistory, report]);

  const memberNameByUuid = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of report?.members ?? []) {
      map.set(m.user.uuid, `${m.user.firstName} ${m.user.lastName}`.trim());
    }
    return map;
  }, [report]);

  useEffect(() => {
    if (generateQuery.isSuccess) {
      void qc.invalidateQueries({ queryKey: ['standup-history'] });
      void qc.invalidateQueries({ queryKey: ['standup-history-batch'] });
    }
  }, [generateQuery.isSuccess, qc]);

  if (!ws) return <PageSpinner label="Loading workspace…" />;

  const handleRegenerate = () => {
    setViewingReport(null);
    void qc.invalidateQueries({ queryKey: ['standup-generate', ws.uuid, reportDate] });
  };

  const handleDateChange = (next: string) => {
    setReportDate(next);
    setViewingReport(null);
  };

  const handleStepDay = (direction: -1 | 1) => {
    handleDateChange(stepWorkingDay(reportDate, direction));
  };

  const handleCopy = async () => {
    if (!report) return;
    const text = toSlackMarkdown(report, view);
    const ok = await copyToClipboard(text);
    if (ok) toast.success('Standup copied for Slack');
    else toast.error('Could not copy to clipboard');
  };

  const handleExport = () => {
    if (!report) return;
    const md = toMarkdownFile(report, view);
    downloadTextFile(`standup-${report.reportDate}.md`, md);
    toast.success('Markdown file downloaded');
  };

  const activeViewBody = (() => {
    if (!report) return null;
    switch (view) {
      case 'team':
        return <TeamView report={report} />;
      case 'focus':
        return <FocusView report={report} />;
      case 'blockers':
        return <BlockersView report={report} />;
      case 'timeline':
        return <TimelineView report={report} />;
      case 'compare':
        return <CompareView report={report} history={batchHistory ?? []} />;
    }
  })();

  const dateLabel = report?.fullDate
    ?? new Date(reportDate).toLocaleDateString(undefined, {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    });

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-4">
      <PageHeader
        breadcrumbs={[{ label: 'Daily Standup' }]}
        subtitle={
          <span className="inline-flex items-center gap-1.5">
            <CalendarClock size={13} /> {dateLabel}
          </span>
        }
      />

      <StandupCommandBar
        date={reportDate}
        onDateChange={handleDateChange}
        onStepDay={handleStepDay}
        view={view}
        onViewChange={setView}
        onRegenerate={handleRegenerate}
        onCopy={handleCopy}
        onExport={handleExport}
        onToggleHistory={() => setHistoryOpen((v) => !v)}
        historyOpen={historyOpen}
        regenerating={generateQuery.isFetching}
        canExport={!!report}
      />

      {report && <StandupKpiStrip report={report} previous={previousSummary} />}

      {generateQuery.isFetching && !report && (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}

      {generateQuery.isError && !report && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-500/30 dark:bg-red-900/20 dark:text-red-300">
          Could not load standup for this date. Try again or pick another date.
        </div>
      )}

      {report && (
        <>
          <StandupSquadSection squads={report.squads} memberNameByUuid={memberNameByUuid} />
          <StandupThresholdSection buckets={report.thresholdBuckets} topHours={report.topHours} />
          <StandupAsksSection asks={report.consolidatedAsks} />
          {activeViewBody}
          <StandupActionItems
            report={report}
            generatedAtLabel={new Date().toLocaleString()}
            timezone={localTimezone}
          />
        </>
      )}

      <StandupHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        items={history ?? []}
        activeUuid={viewingReport}
        onSelect={(h) => {
          setViewingReport(h.uuid);
          setReportDate(h.reportDate);
          setHistoryOpen(false);
        }}
      />
    </div>
  );
}

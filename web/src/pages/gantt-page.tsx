import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Icon } from '@/ui/atoms';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/core/api/client';
import { useProject } from '@/core/hooks/use-projects';
import { useRecents } from '@/core/hooks/use-recents';
import { useActiveView, useViewsForProject } from '@/core/hooks/use-views';
import { Card, Button, Badge, PageSpinner } from '@/ui/primitives';
import { graphColors } from '@/ui/tokens';
import { humanizeStatus } from '@/core/utils/formatters';
import { PageHeader } from '@/ui/layouts/page-header';
import { ViewTabBar } from '@/ui/composites/views/view-tab-bar';
import { ProjectViewSwitcher } from '@/ui/composites/shared/project-view-switcher';
import { ProjectActionsMenu } from '@/ui/composites/project/project-actions-menu';

interface GanttStep {
  stepUuid: string;
  taskUuid: string;
  taskNumber: number;
  taskTitle: string;
  phaseType: string;
  stepKey: string;
  plannedStart: string | null;
  plannedFinish: string | null;
  isCritical: boolean;
  estimatedMinutes: number | null;
}

interface GanttData {
  project: { id: number; uuid: string; name: string; key: string };
  steps: GanttStep[];
  dependencies: Array<{ fromTaskUuid: string; toTaskUuid: string }>;
}

export function GanttPage() {
  const { projectUuid, viewUuid } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: project } = useProject(projectUuid);
  const { data: allViews } = useViewsForProject(projectUuid);
  const { view: activeView, views } = useActiveView(projectUuid, viewUuid);

  useEffect(() => {
    if (activeView && !viewUuid && projectUuid) {
      navigate(`/gantt/${projectUuid}/v/${activeView.uuid}`, { replace: true });
    }
  }, [activeView?.uuid, viewUuid, projectUuid]); // eslint-disable-line react-hooks/exhaustive-deps


  const { data, isLoading } = useQuery({
    queryKey: ['gantt', projectUuid],
    queryFn: () => apiClient.get<GanttData>(`/projects/${projectUuid}/scheduling/gantt`),
    enabled: !!projectUuid,
  });

  const [bannerDismissed, setBannerDismissed] = useState(false);
  const runScheduling = useMutation({
    mutationFn: () =>
      apiClient.post<{ scheduled: number; projectFinish: string | null }>(
        `/projects/${projectUuid}/scheduling/run`,
        {},
      ),
    onSuccess: () => {
      setBannerDismissed(false);
      void qc.invalidateQueries({ queryKey: ['gantt', projectUuid] });
    },
  });

  // Auto-dismiss the scheduler success banner after 10 s
  useEffect(() => {
    if (!runScheduling.data || bannerDismissed) return;
    const timer = window.setTimeout(() => setBannerDismissed(true), 10_000);
    return () => window.clearTimeout(timer);
  }, [runScheduling.data, bannerDismissed]);

  const { addRecent } = useRecents();
  const pagePath = `/gantt/${projectUuid}`;

  useEffect(() => {
    if (project) addRecent(`${project.name} / Gantt`, pagePath);
  }, [project?.uuid]); // eslint-disable-line react-hooks/exhaustive-deps

  const scheduled = useMemo(() => {
    if (!data?.steps) return [];
    return data.steps.filter((s) => s.plannedStart && s.plannedFinish);
  }, [data]);

  const timeline = useMemo(() => {
    if (scheduled.length === 0) return null;
    const start = scheduled.reduce<Date>(
      (acc, s) => {
        const d = new Date(s.plannedStart!);
        return d < acc ? d : acc;
      },
      new Date(scheduled[0].plannedStart!),
    );
    const end = scheduled.reduce<Date>(
      (acc, s) => {
        const d = new Date(s.plannedFinish!);
        return d > acc ? d : acc;
      },
      new Date(scheduled[0].plannedFinish!),
    );
    const totalMs = end.getTime() - start.getTime() || 1;
    return { start, end, totalMs };
  }, [scheduled]);

  if (!project || !allViews) return <PageSpinner label="Loading Gantt…" />;

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[
          { label: 'Spaces', href: '/spaces' },
          { label: project.key, href: `/gantt/${project.uuid}` },
          { label: 'Gantt' },
        ]}
        favorite={{ path: pagePath, label: `${project.name} / Gantt` }}
        viewSwitcher={
          <div className="flex flex-wrap items-center gap-2">
            {projectUuid && <ProjectViewSwitcher projectUuid={projectUuid} />}
            {projectUuid && views && (
              <ViewTabBar
                projectUuid={projectUuid}
                views={views}
                activeUuid={activeView?.uuid}
                isDirty={false}
              />
            )}
          </div>
        }
        primaryAction={
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => runScheduling.mutate()} disabled={runScheduling.isPending}>
              <Icon name="Play" size="sm" /> {runScheduling.isPending ? 'Running…' : 'Run scheduler'}
            </Button>
            <ProjectActionsMenu project={project} />
          </div>
        }
      />

      {runScheduling.data && !bannerDismissed && (
        <div
          data-cy="gantt-scheduler-banner"
          role="status"
          className="flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800 dark:border-green-800/50 dark:bg-green-900/20 dark:text-green-300"
        >
          <span className="flex-1">
            Scheduled {runScheduling.data.scheduled} steps · project finishes{' '}
            {runScheduling.data.projectFinish
              ? new Date(runScheduling.data.projectFinish).toLocaleString()
              : 'n/a'}
          </span>
          <button
            onClick={() => setBannerDismissed(true)}
            data-cy="gantt-scheduler-banner-dismiss"
            aria-label="Dismiss"
            className="shrink-0 rounded p-1 text-green-700 hover:bg-green-100 dark:text-green-400 dark:hover:bg-green-900/40"
          >
            <Icon name="X" size="sm" />
          </button>
        </div>
      )}

      {isLoading && <Card className="p-6 text-sm text-slate-500 dark:text-slate-400">Loading timeline…</Card>}

      {data && scheduled.length === 0 && (
        <Card className="flex flex-col items-center gap-3 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          <p className="text-base text-slate-700 dark:text-slate-200">No planned dates yet</p>
          <p>Run the scheduler to compute the timeline from task estimates and dependencies.</p>
          <Button size="md" onClick={() => runScheduling.mutate()} disabled={runScheduling.isPending} className="mt-2">
            <Icon name="Play" size="sm" /> {runScheduling.isPending ? 'Running…' : 'Run scheduler'}
          </Button>
        </Card>
      )}

      {timeline && scheduled.length > 0 && (
        <Card className="overflow-x-auto p-4">
          <div className="mb-3 flex justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{timeline.start.toLocaleDateString()}</span>
            <span>{timeline.end.toLocaleDateString()}</span>
          </div>
          <GanttTimeline
            scheduled={scheduled}
            dependencies={data?.dependencies ?? []}
            timeline={timeline}
            projectKey={project.key}
          />
          <div className="mt-4 flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 rounded bg-brand-500"></span> Normal
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 rounded bg-red-500"></span> Critical path
            </span>
            <span className="flex items-center gap-1">
              <svg width="20" height="10" aria-hidden="true">
                <line x1="0" y1="5" x2="16" y2="5" stroke={graphColors.edgeExplicit} strokeWidth="1.5" />
                <polygon points="16,2 20,5 16,8" fill={graphColors.edgeExplicit} />
              </svg>
              Dependency
            </span>
          </div>
        </Card>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// GanttTimeline — renders rows + SVG arrows for dependencies
// ---------------------------------------------------------------------------
interface TimelineInfo {
  start: Date;
  end: Date;
  totalMs: number;
}

const ROW_HEIGHT = 26; // px — keep in sync with row class (h-6 + space-y-1)
const LABEL_COL = 280; // px — keep in sync with grid-cols definition

function GanttTimeline({
  scheduled,
  dependencies,
  timeline,
  projectKey,
}: {
  scheduled: GanttStep[];
  dependencies: Array<{ fromTaskUuid: string; toTaskUuid: string }>;
  timeline: TimelineInfo;
  projectKey: string;
}) {
  // Group steps by task so dependency arrows connect task-to-task.
  const stepsByTask = useMemo(() => {
    const map = new Map<string, GanttStep[]>();
    for (const s of scheduled) {
      const arr = map.get(s.taskUuid) ?? [];
      arr.push(s);
      map.set(s.taskUuid, arr);
    }
    return map;
  }, [scheduled]);

  // Arrow descriptors anchored to specific rows (predecessor's last step → successor's first step).
  const arrows = useMemo(() => {
    const rowIndex = new Map<string, number>();
    scheduled.forEach((s, i) => rowIndex.set(s.stepUuid, i));

    type Arrow = {
      fromRow: number;
      toRow: number;
      fromRight: number;
      toLeft: number;
      critical: boolean;
    };
    const out: Arrow[] = [];

    for (const dep of dependencies) {
      const fromSteps = stepsByTask.get(dep.fromTaskUuid);
      const toSteps = stepsByTask.get(dep.toTaskUuid);
      if (!fromSteps || !toSteps || fromSteps.length === 0 || toSteps.length === 0) continue;

      const predecessor = fromSteps.reduce((latest, s) =>
        new Date(s.plannedFinish!).getTime() > new Date(latest.plannedFinish!).getTime() ? s : latest,
      );
      const successor = toSteps.reduce((earliest, s) =>
        new Date(s.plannedStart!).getTime() < new Date(earliest.plannedStart!).getTime() ? s : earliest,
      );

      const fromRow = rowIndex.get(predecessor.stepUuid);
      const toRow = rowIndex.get(successor.stepUuid);
      if (fromRow == null || toRow == null) continue;

      const fromRight = ((new Date(predecessor.plannedFinish!).getTime() - timeline.start.getTime()) / timeline.totalMs) * 100;
      const toLeft = ((new Date(successor.plannedStart!).getTime() - timeline.start.getTime()) / timeline.totalMs) * 100;

      out.push({
        fromRow,
        toRow,
        fromRight,
        toLeft,
        critical: predecessor.isCritical && successor.isCritical,
      });
    }
    return out;
  }, [dependencies, scheduled, stepsByTask, timeline]);

  return (
    <div className="relative">
      <div className="space-y-1">
        {scheduled.map((step) => {
          const start = new Date(step.plannedStart!).getTime();
          const end = new Date(step.plannedFinish!).getTime();
          const leftPct = ((start - timeline.start.getTime()) / timeline.totalMs) * 100;
          const widthPct = Math.max(((end - start) / timeline.totalMs) * 100, 0.5);
          const fullName = humanizeStatus(step.stepKey);
          const barTooltip = `${step.taskTitle}\n${fullName}\n${new Date(step.plannedStart!).toLocaleString()} — ${new Date(step.plannedFinish!).toLocaleString()}`;
          return (
            <div key={step.stepUuid} className="grid grid-cols-[280px_1fr] items-center gap-3">
              <div className="flex items-center gap-2 truncate text-xs">
                <span className="font-mono text-slate-500 dark:text-slate-400">
                  {projectKey}-{step.taskNumber}
                </span>
                <span className="truncate text-slate-700 dark:text-slate-300" title={step.taskTitle}>
                  {step.taskTitle}
                </span>
                <Badge className="ml-auto text-2xs">{step.phaseType[0]}</Badge>
              </div>
              <div className="relative h-6 rounded bg-slate-50 dark:bg-slate-700/50">
                <div
                  className={`absolute top-0.5 h-5 rounded text-2xs leading-5 text-white ${
                    step.isCritical ? 'bg-red-500' : 'bg-brand-500'
                  }`}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  title={barTooltip}
                  data-cy="gantt-bar"
                >
                  <span className="pl-1 pr-1" title={fullName}>
                    {fullName.length > 12 ? `${fullName.slice(0, 12)}…` : fullName}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Dependency arrows overlay. Absolute positioned on top of the bar column. */}
      {arrows.length > 0 && (
        <svg
          data-cy="gantt-dependency-arrows"
          className="pointer-events-none absolute top-0"
          style={{ left: LABEL_COL + 12, right: 0, height: scheduled.length * ROW_HEIGHT }}
          aria-hidden="true"
        >
          <defs>
            <marker id="fp-gantt-arrow-normal" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={graphColors.edgeExplicit} />
            </marker>
            <marker id="fp-gantt-arrow-critical" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={graphColors.dangerStroke} />
            </marker>
          </defs>
          {arrows.map((a, idx) => {
            const y1 = a.fromRow * ROW_HEIGHT + ROW_HEIGHT / 2;
            const y2 = a.toRow * ROW_HEIGHT + ROW_HEIGHT / 2;
            const midX = (a.fromRight + a.toLeft) / 2;
            const stroke = a.critical ? graphColors.dangerStroke : graphColors.edgeExplicit;
            const marker = a.critical ? 'url(#fp-gantt-arrow-critical)' : 'url(#fp-gantt-arrow-normal)';
            // Path: from predecessor finish → horizontal out → vertical → horizontal in → successor start (with arrow head).
            const d = `M ${a.fromRight}% ${y1} L ${midX}% ${y1} L ${midX}% ${y2} L ${a.toLeft}% ${y2}`;
            return (
              <path
                key={idx}
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={1.5}
                markerEnd={marker}
                data-cy="gantt-dependency-arrow"
                data-critical={a.critical}
              />
            );
          })}
        </svg>
      )}
    </div>
  );
}

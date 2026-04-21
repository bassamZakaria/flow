import { useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Calendar, List, Play, Star, Trello } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/core/api/client';
import { useProject } from '@/core/hooks/use-projects';
import { useRecents } from '@/core/hooks/use-recents';
import { useFavorites } from '@/core/hooks/use-favorites';
import { useFeatureFlags } from '@/core/hooks/use-feature-flags';
import { Breadcrumbs } from '@/ui/components/shared/breadcrumbs';
import { Card } from '@/ui/primitives/card';
import { Button } from '@/ui/primitives/button';
import { Badge } from '@/ui/components/shared/badge';
import { humanizeStatus } from '@/core/utils/formatters';
import { PageSpinner } from '@/ui/components/shared/spinner';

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
  const { projectUuid } = useParams();
  const qc = useQueryClient();
  const { data: project } = useProject(projectUuid);

  const { data, isLoading } = useQuery({
    queryKey: ['gantt', projectUuid],
    queryFn: () => apiClient.get<GanttData>(`/projects/${projectUuid}/scheduling/gantt`),
    enabled: !!projectUuid,
  });

  const runScheduling = useMutation({
    mutationFn: () =>
      apiClient.post<{ scheduled: number; projectFinish: string | null }>(
        `/projects/${projectUuid}/scheduling/run`,
        {},
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['gantt', projectUuid] });
    },
  });

  const { addRecent } = useRecents();
  const { isFavorite, addFavorite, removeFavorite } = useFavorites();
  const flags = useFeatureFlags();
  const pagePath = `/gantt/${projectUuid}`;
  const fav = isFavorite(pagePath);

  useEffect(() => {
    if (project) addRecent(`${project.name} / Gantt`, pagePath);
  }, [project?.uuid]); // eslint-disable-line react-hooks/exhaustive-deps

  const scheduled = useMemo(() => {
    if (!data) return [];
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

  if (!project) return <PageSpinner label="Loading Gantt…" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Breadcrumbs items={[
            { label: 'Projects', href: '/projects' },
            { label: project.key, href: `/gantt/${project.uuid}` },
            { label: 'Gantt' },
          ]} />
          <button
            onClick={() => fav ? removeFavorite(pagePath) : addFavorite(`${project.name} / Gantt`, pagePath)}
            className="rounded p-1 text-slate-400 hover:text-amber-500 dark:hover:text-amber-400"
            aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Star size={16} className={fav ? 'fill-amber-400 text-amber-400' : ''} />
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/board/${project.uuid}`}>
            <Button variant="ghost" size="sm"><Trello size={14} /> <span className="hidden sm:inline">Board</span></Button>
          </Link>
          <Link to={`/list/${project.uuid}`}>
            <Button variant="ghost" size="sm"><List size={14} /> <span className="hidden sm:inline">List</span></Button>
          </Link>
          <Link to={`/calendar/${project.uuid}`}>
            <Button variant="ghost" size="sm"><Calendar size={14} /> <span className="hidden sm:inline">Calendar</span></Button>
          </Link>
          {flags.schedulerEnabled && (
            <Button onClick={() => runScheduling.mutate()} disabled={runScheduling.isPending}>
              <Play size={14} /> {runScheduling.isPending ? 'Running…' : 'Run scheduler'}
            </Button>
          )}
        </div>
      </div>

      {runScheduling.data && (
        <div className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          Scheduled {runScheduling.data.scheduled} steps · project finishes{' '}
          {runScheduling.data.projectFinish
            ? new Date(runScheduling.data.projectFinish).toLocaleString()
            : 'n/a'}
        </div>
      )}

      {isLoading && <Card className="p-6 text-sm text-slate-500 dark:text-slate-400">Loading timeline…</Card>}

      {data && scheduled.length === 0 && (
        <Card className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
          No planned dates yet. Click <strong>Run scheduler</strong> above to compute the timeline.
        </Card>
      )}

      {timeline && scheduled.length > 0 && (
        <Card className="overflow-x-auto p-4">
          <div className="mb-3 flex justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{timeline.start.toLocaleDateString()}</span>
            <span>{timeline.end.toLocaleDateString()}</span>
          </div>
          <div className="space-y-1">
            {scheduled.map((step) => {
              const start = new Date(step.plannedStart!).getTime();
              const end = new Date(step.plannedFinish!).getTime();
              const leftPct = ((start - timeline.start.getTime()) / timeline.totalMs) * 100;
              const widthPct = Math.max(((end - start) / timeline.totalMs) * 100, 0.5);
              return (
                <div key={step.stepUuid} className="grid grid-cols-[280px_1fr] items-center gap-3">
                  <div className="flex items-center gap-2 truncate text-xs">
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      {project.key}-{step.taskNumber}
                    </span>
                    <span className="truncate text-slate-700 dark:text-slate-300">{step.taskTitle}</span>
                    <Badge className="ml-auto text-[10px]">{step.phaseType[0]}</Badge>
                  </div>
                  <div className="relative h-6 rounded bg-slate-50 dark:bg-slate-700/50">
                    <div
                      className={`absolute top-0.5 h-5 rounded text-[10px] leading-5 text-white ${
                        step.isCritical ? 'bg-red-500' : 'bg-brand-500'
                      }`}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      title={`${humanizeStatus(step.stepKey)}\n${new Date(step.plannedStart!).toLocaleString()} — ${new Date(step.plannedFinish!).toLocaleString()}`}
                    >
                      <span className="pl-1 pr-1">{humanizeStatus(step.stepKey).slice(0, 12)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 rounded bg-brand-500"></span> Normal
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 rounded bg-red-500"></span> Critical path
            </span>
          </div>
        </Card>
      )}
    </div>
  );
}

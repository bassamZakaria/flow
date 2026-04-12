import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, Play } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/core/api/client';
import { useProject } from '@/core/hooks/use-projects';
import { Card } from '@/ui/primitives/card';
import { Button } from '@/ui/primitives/button';
import { Badge } from '@/ui/components/shared/badge';
import { humanizeStatus } from '@/core/utils/formatters';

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

  if (!project) return <div className="text-sm text-slate-500">Loading…</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/projects">
            <Button variant="ghost" size="sm">
              <ChevronLeft size={16} /> Projects
            </Button>
          </Link>
          <div>
            <div className="text-xs font-mono text-slate-500">{project.key}</div>
            <h1 className="text-xl font-semibold text-slate-900">Gantt — {project.name}</h1>
          </div>
        </div>
        <Button onClick={() => runScheduling.mutate()} disabled={runScheduling.isPending}>
          <Play size={14} /> {runScheduling.isPending ? 'Running…' : 'Run scheduler'}
        </Button>
      </div>

      {runScheduling.data && (
        <div className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          Scheduled {runScheduling.data.scheduled} steps · project finishes{' '}
          {runScheduling.data.projectFinish
            ? new Date(runScheduling.data.projectFinish).toLocaleString()
            : 'n/a'}
        </div>
      )}

      {isLoading && <Card className="p-6 text-sm text-slate-500">Loading timeline…</Card>}

      {data && scheduled.length === 0 && (
        <Card className="p-6 text-center text-sm text-slate-500">
          No planned dates yet. Click <strong>Run scheduler</strong> above to compute the timeline.
        </Card>
      )}

      {timeline && scheduled.length > 0 && (
        <Card className="overflow-x-auto p-4">
          <div className="mb-3 flex justify-between text-xs text-slate-500">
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
                    <span className="font-mono text-slate-500">
                      {project.key}-{step.taskNumber}
                    </span>
                    <span className="truncate text-slate-700">{step.taskTitle}</span>
                    <Badge className="ml-auto text-[10px]">{step.phaseType[0]}</Badge>
                  </div>
                  <div className="relative h-6 rounded bg-slate-50">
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
          <div className="mt-4 flex items-center gap-4 text-xs text-slate-500">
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

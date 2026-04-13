import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Hourglass,
  LayoutDashboard,
  LucideIcon,
  PlayCircle,
} from 'lucide-react';
import { useWorkspaces } from '@/core/hooks/use-workspaces';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import { tasksApi } from '@/core/api/endpoints/tasks.api';
import { apiClient } from '@/core/api/client';
import { Card } from '@/ui/primitives/card';
import { Badge } from '@/ui/components/shared/badge';
import { formatDuration, humanizeStatus, priorityColor, statusColor } from '@/core/utils/formatters';
import { Project, Task, TimeEntry } from '@/core/types/domain';

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string | number;
  tone?: string;
}

function StatCard({ icon: Icon, label, value, tone = 'text-slate-700' }: StatCardProps) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
          <div className={`mt-1 text-3xl font-semibold ${tone}`}>{value}</div>
        </div>
        <div className={`rounded-md bg-slate-50 p-2 ${tone}`}>
          <Icon size={20} />
        </div>
      </div>
    </Card>
  );
}

export function DashboardPage() {
  const { data: workspacesData } = useWorkspaces();
  const workspace = workspacesData?.items[0];
  const { data: projectsData } = useProjectsForWorkspace(workspace?.uuid);
  const projects = projectsData?.items ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-500/10 text-brand-400">
          <LayoutDashboard size={20} />
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {workspace ? `Workspace: ${workspace.name}` : 'No workspace'}
          </p>
        </div>
      </div>

      {projects.length === 0 && (
        <Card className="p-6 text-center text-sm text-slate-500">
          No projects yet — <Link className="text-brand-600 underline" to="/projects">create one</Link> to see metrics.
        </Card>
      )}

      {projects.map((project) => (
        <ProjectDashboardSection key={project.uuid} project={project} />
      ))}
    </div>
  );
}

function ProjectDashboardSection({ project }: { project: Project }) {
  const { data: tasksData } = useQuery({
    queryKey: ['dashboard-tasks', project.uuid],
    queryFn: () => tasksApi.listForProject(project.uuid, { pageSize: 200 }),
  });
  const { data: timeEntriesData } = useQuery({
    queryKey: ['dashboard-running', project.uuid],
    queryFn: () =>
      apiClient.get<{ items: TimeEntry[]; meta: unknown }>('/time-entries', { pageSize: 100 }),
  });

  const tasks = tasksData?.items ?? [];
  const metrics = useMemo(() => computeMetrics(tasks), [tasks]);

  const runningTimers = (timeEntriesData?.items ?? []).filter((e) => !e.endTime);

  return (
    <Card className="p-6">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="text-xs font-mono text-slate-500">{project.key}</div>
          <h2 className="text-lg font-semibold text-slate-900">{project.name}</h2>
        </div>
        <Link
          to={`/board/${project.uuid}`}
          className="text-sm text-brand-600 hover:underline"
        >
          Open board →
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard icon={Circle} label="To do" value={metrics.todo} tone="text-slate-700" />
        <StatCard icon={PlayCircle} label="In progress" value={metrics.active} tone="text-blue-600" />
        <StatCard icon={CheckCircle2} label="Done" value={metrics.done} tone="text-green-600" />
        <StatCard icon={Flame} label="Urgent" value={metrics.urgent} tone="text-red-600" />
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700">
            <Hourglass size={16} /> Tasks by status
          </div>
          <div className="space-y-2">
            {tasks.slice(0, 6).map((t) => (
              <div
                key={t.uuid}
                className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50 px-3 py-2"
              >
                <div className="flex-1 truncate">
                  <span className="mr-2 font-mono text-xs text-slate-500">
                    {project.key}-{t.taskNumber}
                  </span>
                  <span className="text-sm text-slate-900">{t.title}</span>
                </div>
                <div className="flex gap-1">
                  <Badge tone={statusColor(t.overallStatus)}>
                    {humanizeStatus(t.overallStatus)}
                  </Badge>
                  <Badge tone={priorityColor(t.priority)}>{humanizeStatus(t.priority)}</Badge>
                </div>
              </div>
            ))}
            {tasks.length === 0 && (
              <div className="rounded-md border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                No tasks yet
              </div>
            )}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700">
            <Clock size={16} /> Running timers
          </div>
          {runningTimers.length > 0 ? (
            <div className="space-y-2">
              {runningTimers.map((e) => (
                <div
                  key={e.uuid}
                  className="flex items-center justify-between rounded-md border border-blue-200 bg-blue-50 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75"></span>
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-500"></span>
                    </span>
                    <span className="text-sm text-slate-700">
                      {e.description ?? 'Untitled timer'}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500">
                    started {new Date(e.startTime).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-md border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
              No running timers
            </div>
          )}

          <div className="mt-4 flex items-center gap-2 text-sm font-semibold text-slate-700">
            <Activity size={16} /> Estimates rolled up
          </div>
          <div className="mt-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Total estimated</span>
              <span className="font-medium text-slate-900">
                {formatDuration(metrics.totalEstimate)}
              </span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-slate-500">Tasks with estimates</span>
              <span className="font-medium text-slate-900">{metrics.tasksWithEstimates} / {tasks.length}</span>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

function computeMetrics(tasks: Task[]) {
  const todo = tasks.filter((t) => t.overallStatus === 'TODO').length;
  const active = tasks.filter((t) => t.overallStatus === 'ACTIVE').length;
  const done = tasks.filter((t) => t.overallStatus === 'DONE').length;
  const urgent = tasks.filter((t) => t.priority === 'URGENT').length;
  const totalEstimate = tasks.reduce((sum, t) => sum + (t.estimatedTotalMinutes ?? 0), 0);
  const tasksWithEstimates = tasks.filter((t) => (t.estimatedTotalMinutes ?? 0) > 0).length;
  return { todo, active, done, urgent, totalEstimate, tasksWithEstimates };
}

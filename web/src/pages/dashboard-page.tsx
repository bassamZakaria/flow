import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Circle,
  Flame,
  LayoutDashboard,
  LucideIcon,
  PlayCircle,
} from 'lucide-react';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import { tasksApi } from '@/core/api/endpoints/tasks.api';
import { apiClient } from '@/core/api/client';
import { Card } from '@/ui/primitives/card';
import { formatDuration } from '@/core/utils/formatters';
import { Project, Task, User } from '@/core/types/domain';

// Dashboard widgets
import { StatusChart } from '@/ui/components/dashboard/status-chart';
import { PriorityBar } from '@/ui/components/dashboard/priority-bar';
import { OverdueTasks } from '@/ui/components/dashboard/overdue-tasks';
import { RecentActivity } from '@/ui/components/dashboard/recent-activity';
import { MyTasks } from '@/ui/components/dashboard/my-tasks';
import { TimeSummary } from '@/ui/components/dashboard/time-summary';
import { MyUpcomingTimeOff, TeamOutToday } from '@/ui/components/dashboard/time-off-widgets';
import { useAuth } from '@/core/hooks/use-auth';

// ---------------------------------------------------------------------------
// Dashboard page
// ---------------------------------------------------------------------------
export function DashboardPage() {
  const { user: authUser } = useAuth();
  const { workspace } = useCurrentWorkspace();
  const { data: projectsData } = useProjectsForWorkspace(workspace?.uuid);
  const projects = projectsData?.items ?? [];

  // Fetch all tasks across all projects.
  // Query key starts with 'tasks' so existing `invalidateQueries({ queryKey: ['tasks'] })`
  // calls in useCreateTask / useUpdateTask / useMoveTask refresh this view automatically.
  const projectUuids = projects.map((p) => p.uuid);
  const { data: allTasksArrays } = useQuery({
    queryKey: ['tasks', 'dashboard-all', projectUuids],
    queryFn: async () => {
      if (projectUuids.length === 0) return [];
      const results = await Promise.all(
        projectUuids.map((uuid) => tasksApi.listForProject(uuid, { pageSize: 200 })),
      );
      return results.flatMap((r) => r.items);
    },
    enabled: projectUuids.length > 0,
  });
  const allTasks: Task[] = allTasksArrays ?? [];

  // Prefer the authenticated user; fall back to the first user so dev (auth off) still renders.
  const { data: usersData } = useQuery({
    queryKey: ['dashboard-users'],
    queryFn: () => apiClient.get<{ items: User[]; meta: unknown }>('/users', { pageSize: 1 }),
    enabled: !authUser,
  });
  const currentUser: User | undefined = authUser
    ? ({
        id: 0,
        uuid: authUser.uuid,
        email: authUser.email,
        firstName: authUser.firstName,
        lastName: authUser.lastName,
        avatarUrl: authUser.avatarUrl ?? null,
        isActive: true,
      } as User)
    : usersData?.items?.[0];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-500/10 text-brand-400">
          <LayoutDashboard size={20} />
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {workspace ? `Workspace: ${workspace.name}` : 'No workspace'}
            {currentUser && (
              <span className="ml-2 text-slate-400 dark:text-slate-500">
                | {currentUser.firstName} {currentUser.lastName}
              </span>
            )}
          </p>
        </div>
      </div>

      {projects.length === 0 ? (
        <Card className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
          No projects yet &mdash;{' '}
          <Link className="text-brand-600 underline dark:text-brand-400" to="/projects">
            create one
          </Link>{' '}
          to see metrics.
        </Card>
      ) : (
        <>
          {/* ================================================================
              Widget Grid
              ================================================================ */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {/* Row 1 */}
            <StatusChart tasks={allTasks} />
            <PriorityBar tasks={allTasks} />
            <TimeSummary />

            {/* Row 2 */}
            <OverdueTasks tasks={allTasks} projects={projects} />
            <MyTasks tasks={allTasks} projects={projects} currentUserId={currentUser?.id} />
            <RecentActivity />

            {/* Row 3 — HR */}
            <MyUpcomingTimeOff userUuid={authUser?.uuid} />
            <TeamOutToday />
          </div>

          {/* ================================================================
              Per-project summaries (kept from previous dashboard)
              ================================================================ */}
          <div>
            <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">Projects</h2>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {projects.map((project) => (
                <ProjectSummaryCard key={project.uuid} project={project} allTasks={allTasks} />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Compact project summary card (replaces the old full-width sections)
// ---------------------------------------------------------------------------
function ProjectSummaryCard({ project, allTasks }: { project: Project; allTasks: Task[] }) {
  const projectTasks = useMemo(
    () => allTasks.filter((t) => t.projectId === project.id),
    [allTasks, project.id],
  );

  const metrics = useMemo(() => computeMetrics(projectTasks), [projectTasks]);

  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <div className="font-mono text-xs text-slate-500 dark:text-slate-400">{project.key}</div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">{project.name}</h3>
        </div>
        <Link
          to={`/board/${project.uuid}`}
          className="text-xs text-brand-600 hover:underline dark:text-brand-400"
        >
          Board &rarr;
        </Link>
      </div>

      {/* Mini stat row */}
      <div className="grid grid-cols-4 gap-2">
        <MiniStat icon={Circle} label="Todo" value={metrics.todo} tone="text-slate-500" />
        <MiniStat icon={PlayCircle} label="Active" value={metrics.active} tone="text-blue-500" />
        <MiniStat icon={CheckCircle2} label="Done" value={metrics.done} tone="text-green-500" />
        <MiniStat icon={Flame} label="Urgent" value={metrics.urgent} tone="text-red-500" />
      </div>

      {/* Progress bar */}
      {projectTasks.length > 0 && (
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">Progress</span>
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {Math.round((metrics.done / projectTasks.length) * 100)}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${(metrics.done / projectTasks.length) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Estimate */}
      {metrics.totalEstimate > 0 && (
        <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>Estimated total</span>
          <span className="font-medium text-slate-700 dark:text-slate-300">
            {formatDuration(metrics.totalEstimate)}
          </span>
        </div>
      )}
    </Card>
  );
}

function MiniStat({ icon: Icon, label, value, tone }: { icon: LucideIcon; label: string; value: number; tone: string }) {
  return (
    <div className="text-center">
      <Icon size={14} className={`mx-auto ${tone}`} />
      <div className="mt-0.5 text-lg font-semibold text-slate-900 dark:text-white">{value}</div>
      <div className="text-[10px] uppercase tracking-wider text-slate-400">{label}</div>
    </div>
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

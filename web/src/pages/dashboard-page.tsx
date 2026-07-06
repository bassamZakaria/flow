import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Icon, type IconName } from '@/ui/atoms';
import { PageHeader } from '@/ui/layouts/page-header';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import { tasksApi } from '@/core/api/endpoints/tasks.api';
import { apiClient } from '@/core/api/client';
import { Card, SkeletonDashboard } from '@/ui/primitives';
import { formatDuration } from '@/core/utils/formatters';
import { Project, Task, User } from '@/core/types/domain';

// Dashboard widgets
import { StatusChart } from '@/ui/composites/dashboard/status-chart';
import { PriorityBar } from '@/ui/composites/dashboard/priority-bar';
import { OverdueTasks } from '@/ui/composites/dashboard/overdue-tasks';
import { RecentActivity } from '@/ui/composites/dashboard/recent-activity';
import { MyTasks } from '@/ui/composites/dashboard/my-tasks';
import { TimeSummary } from '@/ui/composites/dashboard/time-summary';
import { MyUpcomingTimeOff, TeamOutToday } from '@/ui/composites/dashboard/time-off-widgets';
import { useAuth } from '@/core/hooks/use-auth';

// ---------------------------------------------------------------------------
// Dashboard page
// ---------------------------------------------------------------------------
export function DashboardPage() {
  const { user: authUser } = useAuth();
  const { workspace } = useCurrentWorkspace();
  const { data: projectsData } = useProjectsForWorkspace(workspace?.uuid);
  const projects = projectsData?.items ?? [];

  // Query key starts with 'tasks' so existing `invalidateQueries({ queryKey: ['tasks'] })`
  // calls in useCreateTask / useUpdateTask / useMoveTask refresh this view automatically.
  const { data: allTasksResult, isLoading: tasksLoading } = useQuery({
    queryKey: ['tasks', 'dashboard-all', workspace?.uuid],
    queryFn: () => tasksApi.listForWorkspace(workspace!.uuid, { pageSize: 100 }),
    enabled: !!workspace,
  });
  const allTasks: Task[] = allTasksResult?.items ?? [];
  // The list endpoint caps pageSize at 100, so on large workspaces these
  // widgets aggregate a partial set. Surface that instead of showing silently
  // wrong totals/percentages.
  const totalTaskCount = allTasksResult?.meta?.total ?? allTasks.length;
  const tasksTruncated = totalTaskCount > allTasks.length;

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
      <PageHeader
        breadcrumbs={[{ label: 'Dashboard' }]}
        subtitle={
          <>
            {workspace ? `Workspace: ${workspace.name}` : 'No workspace'}
            {currentUser && (
              <span className="ml-2 text-slate-400 dark:text-slate-500">
                | {currentUser.firstName} {currentUser.lastName}
              </span>
            )}
          </>
        }
      />

      {tasksLoading ? (
        <SkeletonDashboard />
      ) : projects.length === 0 ? (
        <Card className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
          No projects yet &mdash;{' '}
          <Link className="text-brand-600 underline dark:text-brand-400" to="/spaces">
            create one
          </Link>{' '}
          to see metrics.
        </Card>
      ) : (
        <>
          {/* ================================================================
              Widget Grid
              ================================================================ */}
          {tasksTruncated && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
              Showing metrics for {allTasks.length} of {totalTaskCount} tasks. Totals below are a partial view.
            </div>
          )}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {/* Row 1 */}
            <StatusChart tasks={allTasks} />
            <PriorityBar tasks={allTasks} />
            <TimeSummary />

            {/* Row 2 */}
            <OverdueTasks tasks={allTasks} projects={projects} />
            <MyTasks tasks={allTasks} projects={projects} currentUserUuid={currentUser?.uuid} />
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
        <MiniStat icon="Circle" label="Todo" value={metrics.todo} tone="text-slate-500 dark:text-slate-400" />
        <MiniStat icon="PlayCircle" label="Active" value={metrics.active} tone="text-blue-500 dark:text-blue-400" />
        <MiniStat icon="CheckCircle2" label="Done" value={metrics.done} tone="text-green-500 dark:text-green-400" />
        <MiniStat icon="Flame" label="Urgent" value={metrics.urgent} tone="text-red-500 dark:text-red-400" />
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

function MiniStat({ icon, label, value, tone }: { icon: IconName; label: string; value: number; tone: string }) {
  return (
    <div className="text-center">
      <Icon name={icon} size="sm" className={`mx-auto ${tone}`} />
      <div className="mt-0.5 text-lg font-semibold text-slate-900 dark:text-white">{value}</div>
      <div className="text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500">{label}</div>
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

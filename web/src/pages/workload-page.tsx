import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { PageHeader } from '@/ui/layouts/page-header';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import { useUsers } from '@/core/hooks/use-users';
import { tasksApi } from '@/core/api/endpoints/tasks.api';
import { useUpdateTask } from '@/core/hooks/use-tasks';
import { Card } from '@/ui/primitives/card';
import { Select } from '@/ui/primitives/input';
import { Avatar } from '@/ui/components/shared/avatar';
import { Badge } from '@/ui/components/shared/badge';
import { DateField } from '@/ui/components/shared/form-fields';
import { formatDuration, humanizeStatus, statusColor } from '@/core/utils/formatters';
import { Project, Task, User } from '@/core/types/domain';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type DateRange = 'week' | 'month' | 'custom';

interface UserWorkload {
  user: User;
  tasks: Task[];
  totalEstimateMinutes: number;
  todoCount: number;
  activeCount: number;
  doneCount: number;
  capacityMinutes: number;
  utilization: number;
  status: 'light' | 'on-track' | 'near-capacity' | 'overloaded';
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const HOURS_PER_DAY = 8;

function getCapacityMinutes(range: DateRange, customDays?: number): number {
  const days = range === 'week' ? 5 : range === 'month' ? 22 : (customDays ?? 5);
  return days * HOURS_PER_DAY * 60;
}

function countBusinessDays(fromStr: string, toStr: string): number {
  if (!fromStr || !toStr) return 0;
  const from = new Date(fromStr + 'T00:00:00');
  const to = new Date(toStr + 'T00:00:00');
  if (isNaN(from.getTime()) || isNaN(to.getTime())) return 0;
  if (from > to) return 0;
  let count = 0;
  const cursor = new Date(from);
  while (cursor <= to) {
    const dow = cursor.getDay();
    if (dow !== 0 && dow !== 6) count++;
    cursor.setDate(cursor.getDate() + 1);
  }
  return count;
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function isoOffsetDays(baseStr: string, delta: number): string {
  const d = new Date(baseStr + 'T00:00:00');
  d.setDate(d.getDate() + delta);
  return d.toISOString().slice(0, 10);
}

type WorkloadStatus = 'light' | 'on-track' | 'near-capacity' | 'overloaded';

function getWorkloadStatus(utilization: number): WorkloadStatus {
  if (utilization > 100) return 'overloaded';
  if (utilization >= 86) return 'near-capacity';
  if (utilization >= 61) return 'on-track';
  return 'light';
}

function statusLabel(status: WorkloadStatus): string {
  switch (status) {
    case 'light': return 'Light';
    case 'on-track': return 'On track';
    case 'near-capacity': return 'Near capacity';
    case 'overloaded': return 'Overloaded';
  }
}

function statusTone(status: WorkloadStatus): string {
  switch (status) {
    case 'light':
      return 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200';
    case 'on-track':
      return 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400';
    case 'near-capacity':
      return 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400';
    case 'overloaded':
      return 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400';
  }
}

function statusTextClass(status: WorkloadStatus): string {
  switch (status) {
    case 'light': return 'text-slate-600 dark:text-slate-300';
    case 'on-track': return 'text-blue-600 dark:text-blue-400';
    case 'near-capacity': return 'text-amber-600 dark:text-amber-400';
    case 'overloaded': return 'text-red-600 dark:text-red-400';
  }
}

function barColor(utilization: number): string {
  const status = getWorkloadStatus(utilization);
  switch (status) {
    case 'light': return 'bg-slate-400';
    case 'on-track': return 'bg-blue-500';
    case 'near-capacity': return 'bg-amber-500';
    case 'overloaded': return 'bg-red-500';
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function WorkloadPage() {
  const [dateRange, setDateRange] = useState<DateRange>('week');
  const [customFrom, setCustomFrom] = useState<string>(() => isoOffsetDays(todayIsoDate(), -4));
  const [customTo, setCustomTo] = useState<string>(todayIsoDate);
  const [expandedUser, setExpandedUser] = useState<string | null>(null);
  const [showUnassigned, setShowUnassigned] = useState(false);
  const [dropTargetUserUuid, setDropTargetUserUuid] = useState<string | null>(null);
  const updateTask = useUpdateTask();

  const customDays = dateRange === 'custom' ? countBusinessDays(customFrom, customTo) : undefined;
  const customRangeInvalid = dateRange === 'custom' && (!customFrom || !customTo || customFrom > customTo);

  const { workspace } = useCurrentWorkspace();
  const { data: projectsData } = useProjectsForWorkspace(workspace?.uuid);
  const projects = projectsData?.items ?? [];
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];

  // Fetch tasks for all projects at once
  const { data: allTasksData, isLoading } = useQuery({
    queryKey: ['workload-tasks', projects.map((p) => p.uuid)],
    queryFn: async () => {
      const results = await Promise.allSettled(
        projects.map((project) =>
          tasksApi
            .listForProject(project.uuid, { pageSize: 100 })
            .then((res) => ({ project, tasks: res.items })),
        ),
      );
      const tasksByProject: { project: Project; tasks: Task[] }[] = [];
      for (const r of results) {
        if (r.status === 'fulfilled') tasksByProject.push(r.value);
      }
      return tasksByProject;
    },
    enabled: projects.length > 0,
  });

  // Build per-user workload data
  const workloads = useMemo<UserWorkload[]>(() => {
    if (!allTasksData || users.length === 0) return [];

    const capacityMinutes = getCapacityMinutes(dateRange, customDays);

    // Group tasks by user
    const userTaskMap = new Map<string, Task[]>();
    for (const { tasks } of allTasksData) {
      for (const task of tasks) {
        // Check assignees array first, then single assignee
        const assigneeUuids: string[] = [];
        if (task.assignees && task.assignees.length > 0) {
          for (const a of task.assignees) assigneeUuids.push(a.uuid);
        } else if (task.assignee) {
          assigneeUuids.push(task.assignee.uuid);
        }

        for (const uuid of assigneeUuids) {
          if (!userTaskMap.has(uuid)) userTaskMap.set(uuid, []);
          userTaskMap.get(uuid)!.push(task);
        }
      }
    }

    const result: UserWorkload[] = users.map((user) => {
      const tasks = userTaskMap.get(user.uuid) ?? [];
      // Only consider non-done/non-cancelled tasks for workload
      const activeTasks = tasks.filter(
        (t) => t.overallStatus === 'TODO' || t.overallStatus === 'ACTIVE',
      );
      const totalEstimateMinutes = activeTasks.reduce(
        (sum, t) => sum + (t.estimatedTotalMinutes ?? 0),
        0,
      );
      const todoCount = tasks.filter((t) => t.overallStatus === 'TODO').length;
      const activeCount = tasks.filter((t) => t.overallStatus === 'ACTIVE').length;
      const doneCount = tasks.filter((t) => t.overallStatus === 'DONE').length;
      const utilization = capacityMinutes > 0
        ? Math.round((totalEstimateMinutes / capacityMinutes) * 100)
        : 0;

      return {
        user,
        tasks,
        totalEstimateMinutes,
        todoCount,
        activeCount,
        doneCount,
        capacityMinutes,
        utilization,
        status: getWorkloadStatus(utilization),
      };
    });

    // Hide users with no tasks unless toggled on
    const filtered = showUnassigned ? result : result.filter((wl) => wl.tasks.length > 0);
    // Sort by utilization descending
    return filtered.sort((a, b) => b.utilization - a.utilization);
  }, [allTasksData, users, dateRange, customDays, showUnassigned]);

  const capacityHours = getCapacityMinutes(dateRange, customDays) / 60;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Workload' }]}
        subtitle={`Capacity based on ${HOURS_PER_DAY}h/day · ${capacityHours}h total`}
        tools={
            <>
              <div>
                <Select
                  value={dateRange}
                  onChange={(e) => setDateRange(e.target.value as DateRange)}
                  className="w-full sm:w-44"
                  data-cy="workload-range-select"
                  aria-label="Date range"
                >
                  <option value="week">This week (5 days)</option>
                  <option value="month">This month (22 days)</option>
                  <option value="custom">Custom range</option>
                </Select>
              </div>
              {dateRange === 'custom' && (
                <>
                  <div data-cy="workload-custom-from">
                    <DateField
                      value={customFrom}
                      onChange={(next) => setCustomFrom(next ?? '')}
                      placeholder="From date"
                      ariaLabel="Custom range start date"
                    />
                  </div>
                  <div data-cy="workload-custom-to">
                    <DateField
                      value={customTo}
                      onChange={(next) => setCustomTo(next ?? '')}
                      placeholder="To date"
                      ariaLabel="Custom range end date"
                    />
                  </div>
                </>
              )}
              <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={showUnassigned}
                  onChange={(e) => setShowUnassigned(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600"
                />
                Show unassigned
              </label>
            </>
          }
        />

      {customRangeInvalid && (
        <div className="text-sm text-red-600 dark:text-red-400" role="alert">
          Please pick a valid date range (From must be on or before To).
        </div>
      )}

      {/* Loading state */}
      {isLoading && (
        <div className="text-sm text-slate-500 dark:text-slate-400">Loading workload data...</div>
      )}

      {/* Empty state */}
      {!isLoading && workloads.length === 0 && (
        <Card className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          No users or tasks found. Make sure you have projects with assigned tasks.
        </Card>
      )}

      {/* Workload rows */}
      <div className="space-y-3">
        {workloads.map((wl) => {
          const isExpanded = expandedUser === wl.user.uuid;
          const barWidth = Math.min(wl.utilization, 120);
          const allocatedHours = wl.totalEstimateMinutes / 60;

          const isDropTarget = dropTargetUserUuid === wl.user.uuid;
          return (
            <Card
              key={wl.user.uuid}
              className={`overflow-hidden transition-shadow ${isDropTarget ? 'ring-2 ring-brand-500 dark:ring-brand-400' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                if (dropTargetUserUuid !== wl.user.uuid) setDropTargetUserUuid(wl.user.uuid);
              }}
              onDragLeave={() => setDropTargetUserUuid((cur) => (cur === wl.user.uuid ? null : cur))}
              onDrop={(e) => {
                e.preventDefault();
                setDropTargetUserUuid(null);
                const taskUuid = e.dataTransfer.getData('application/x-flow-task');
                const fromUserUuid = e.dataTransfer.getData('application/x-flow-from-user');
                if (!taskUuid || fromUserUuid === wl.user.uuid) return;
                const patch = { assigneeUuid: wl.user.uuid } as Parameters<typeof updateTask.mutate>[0]['patch'];
                updateTask.mutate({ uuid: taskUuid, patch });
              }}
            >
              {/* Main row */}
              <button
                className="flex w-full items-center gap-4 p-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-700/30"
                onClick={() => setExpandedUser(isExpanded ? null : wl.user.uuid)}
                aria-expanded={isExpanded}
              >
                {/* Expand icon */}
                <span className="text-slate-400 dark:text-slate-500">
                  {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </span>

                {/* Avatar + name */}
                <div className="flex min-w-0 flex-1 items-center gap-3 sm:min-w-[160px] sm:flex-none">
                  <Avatar
                    name={`${wl.user.firstName} ${wl.user.lastName}`}
                    src={wl.user.avatarUrl}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
                      {wl.user.firstName} {wl.user.lastName}
                    </div>
                    <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {wl.user.email}
                    </div>
                  </div>
                </div>

                {/* Capacity bar */}
                <div className="hidden flex-1 items-center gap-3 md:flex">
                  <div className="flex-1">
                    <div className="relative h-6 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                      {/* Capacity reference line at 100% */}
                      <div className="absolute right-0 top-0 h-full w-px bg-slate-300 dark:bg-slate-500" />
                      {/* Allocated fill */}
                      <div
                        className={`h-full rounded-full transition-all ${barColor(wl.utilization)}`}
                        style={{ width: `${Math.min(barWidth, 100)}%` }}
                      />
                      {/* Overflow indicator */}
                      {wl.utilization > 100 && (
                        <div
                          className="absolute top-0 h-full rounded-r-full bg-red-500/30"
                          style={{ left: '100%', width: `${barWidth - 100}%` }}
                        />
                      )}
                    </div>
                    <div className="mt-1 flex justify-between text-xs text-slate-400 dark:text-slate-500">
                      <span>{allocatedHours.toFixed(1)}h allocated</span>
                      <span>{capacityHours}h capacity</span>
                    </div>
                  </div>
                </div>

                {/* Utilization percentage */}
                <div className="w-16 text-right">
                  <span className={`text-lg font-bold ${statusTextClass(wl.status)}`}>
                    {wl.utilization}%
                  </span>
                </div>

                {/* Task count */}
                <div className="hidden sm:block">
                  <Badge tone="bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    {wl.tasks.length} task{wl.tasks.length !== 1 ? 's' : ''}
                  </Badge>
                </div>

                {/* Status badge */}
                <div className="hidden sm:block w-20">
                  <Badge tone={statusTone(wl.status)}>
                    {statusLabel(wl.status)}
                  </Badge>
                </div>
              </button>

              {/* Mobile capacity bar (visible only on small screens) */}
              <div className="px-4 pb-3 md:hidden">
                <div className="relative h-4 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                  <div
                    className={`h-full rounded-full transition-all ${barColor(wl.utilization)}`}
                    style={{ width: `${Math.min(barWidth, 100)}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between text-xs text-slate-400 dark:text-slate-500">
                  <span>{allocatedHours.toFixed(1)}h / {capacityHours}h</span>
                  <span>{wl.tasks.length} tasks</span>
                </div>
              </div>

              {/* Expanded task list */}
              {isExpanded && (
                <div className="border-t border-slate-100 bg-slate-50/50 p-4 dark:border-slate-700 dark:bg-slate-800/50">
                  {/* Status summary */}
                  <div className="mb-3 flex gap-3 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      Todo: <span className="font-semibold text-slate-700 dark:text-slate-300">{wl.todoCount}</span>
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      Active: <span className="font-semibold text-blue-600 dark:text-blue-400">{wl.activeCount}</span>
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      Done: <span className="font-semibold text-green-600 dark:text-green-400">{wl.doneCount}</span>
                    </span>
                  </div>

                  {/* Task list */}
                  {wl.tasks.length === 0 ? (
                    <div className="text-center text-sm text-slate-400 dark:text-slate-500">
                      No tasks assigned
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {wl.tasks.map((task) => (
                        <div
                          key={task.uuid}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('application/x-flow-task', task.uuid);
                            e.dataTransfer.setData('application/x-flow-from-user', wl.user.uuid);
                          }}
                          className="flex cursor-grab items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 active:cursor-grabbing dark:border-slate-600 dark:bg-slate-700/50"
                          title="Drag to reassign to another teammate"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="shrink-0 font-mono text-xs text-slate-400 dark:text-slate-500">
                              #{task.taskNumber}
                            </span>
                            <span className="truncate text-sm text-slate-900 dark:text-slate-100">
                              {task.title}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2 ml-3">
                            <Badge tone={statusColor(task.overallStatus)}>
                              {humanizeStatus(task.overallStatus)}
                            </Badge>
                            <span className="text-xs text-slate-500 dark:text-slate-400 w-12 text-right">
                              {formatDuration(task.estimatedTotalMinutes)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

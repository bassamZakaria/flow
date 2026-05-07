import { useMemo, useState } from 'react';
import { Icon } from '@/ui/atoms';
import { Button, EmptyState, PageSpinner, Skeleton } from '@/ui/primitives';
import { PageHeader } from '@/ui/layouts/page-header';
import { useAuth } from '@/core/hooks/use-auth';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useTasksForWorkspace } from '@/core/hooks/use-tasks';
import {
  useAddPlanItem,
  useCommitPlan,
  useDailyPlanToday,
  useRemovePlanItem,
  useReorderPlan,
  useUpdatePlanItem,
} from '@/core/hooks/use-daily-plan';
import { useStartTimer, useStopTimer, useRunningTimer } from '@/core/hooks/use-timer';
import { FocusList } from '@/ui/composites/focus/focus-list';
import { FocusFitStrip } from '@/ui/composites/focus/focus-fit-strip';
import { AddFromMyTasksDialog } from '@/ui/composites/focus/add-from-my-tasks-dialog';
import type { DailyPlanItemDto, DailyPlanItemStatus } from '@/core/types/daily-plan';
import type { Task } from '@/core/types/domain';

export function FocusPage() {
  const { user } = useAuth();
  const { workspace } = useCurrentWorkspace();
  const wsUuid = workspace?.uuid;

  const planQuery = useDailyPlanToday(wsUuid);
  const [taskQuery, setTaskQuery] = useState('');
  // Search runs server-side via `q` so any task across the workspace is reachable —
  // not only those assigned to me. pageSize is generous so the dialog can still
  // show recent matches without a query.
  const tasksQuery = useTasksForWorkspace(wsUuid, {
    pageSize: 50,
    ...(taskQuery.trim() ? { q: taskQuery.trim() } : {}),
  });
  const runningTimer = useRunningTimer(user?.uuid);

  const addItem = useAddPlanItem(wsUuid);
  const updateItem = useUpdatePlanItem(wsUuid);
  const removeItem = useRemovePlanItem(wsUuid);
  const reorderPlan = useReorderPlan(wsUuid);
  const commitPlan = useCommitPlan(wsUuid);
  const startTimer = useStartTimer();
  const stopTimer = useStopTimer();

  const [addOpen, setAddOpen] = useState(false);

  const plan = planQuery.data;
  const items: DailyPlanItemDto[] = plan?.items ?? [];

  const totalActuals = useMemo(() => items.reduce((s, i) => s + i.actualMinutes, 0), [items]);

  const alreadyOnPlan = useMemo(() => {
    const set = new Set<string>();
    for (const i of items) if (i.taskUuid) set.add(i.taskUuid);
    return set;
  }, [items]);

  if (!workspace || !user) return <PageSpinner label="Loading workspace…" />;

  const handleAdd = (task: Task) => {
    addItem.mutate({ taskUuid: task.uuid });
    setAddOpen(false);
  };

  const handleStart = (item: DailyPlanItemDto) => {
    if (!item.taskUuid) return;
    // Auto-commit on first play once the day has items. Replaces the old
    // explicit "Start the day" ceremony — the spec opt-out moves to a
    // future preference.
    if (!plan?.committedAt && items.length > 0) {
      commitPlan.mutate();
    }
    startTimer.mutate({ taskUuid: item.taskUuid, userUuid: user.uuid });
  };
  const handleStop = (_item: DailyPlanItemDto) => {
    if (runningTimer.data?.uuid) stopTimer.mutate(runningTimer.data.uuid);
  };

  const handleStatus = (item: DailyPlanItemDto, next: DailyPlanItemStatus) => {
    updateItem.mutate({ itemUuid: item.uuid, status: next });
  };
  const handleTogglePrivate = (item: DailyPlanItemDto) => {
    updateItem.mutate({ itemUuid: item.uuid, isPrivate: !item.isPrivate });
  };
  const handlePlannedMinutes = (itemUuid: string, next: number) => {
    updateItem.mutate({ itemUuid, plannedMinutes: next });
  };
  const handleRemove = (item: DailyPlanItemDto) => removeItem.mutate(item.uuid);
  const handleReorder = (orderedUuids: string[]) => reorderPlan.mutate(orderedUuids);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader
        breadcrumbs={[{ label: 'Focus' }]}
        subtitle={
          <span className="inline-flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
            <Icon name="CalendarDays" size={13} aria-hidden />
            {plan?.planDate ?? new Date().toISOString().slice(0, 10)}
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAddOpen(true)}
              className="whitespace-nowrap"
            >
              <Icon name="Plus" size="sm" aria-hidden />
              Add task
            </Button>
            {plan?.committedAt && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                <Icon name="Check" size="sm" aria-hidden /> Day started
              </span>
            )}
          </div>
        }
      />

      {planQuery.isLoading ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon="ListTodo"
          title="Nothing on Focus yet"
          description="Pick the tasks you'll actually work on, type planned minutes per row, then press play to start the day."
          action={
            <Button onClick={() => setAddOpen(true)} variant="primary" size="sm" autoFocus>
              <Icon name="Plus" size="sm" aria-hidden />
              Add a task
            </Button>
          }
        />
      ) : (
        <>
          <FocusFitStrip
            totalPlannedMinutes={plan?.totalPlannedMinutes ?? 0}
            workdayMinutes={plan?.workdayMinutes ?? 480}
            actualMinutesSoFar={totalActuals}
            committedAt={plan?.committedAt ?? null}
            plannedDeltaMinutes={plan?.plannedDeltaMinutes ?? null}
          />
          <FocusList
            items={items}
            onReorder={handleReorder}
            onPlannedMinutesChange={handlePlannedMinutes}
            onStartTimer={handleStart}
            onStopTimer={handleStop}
            onTogglePrivate={handleTogglePrivate}
            onChangeStatus={handleStatus}
            onRemove={handleRemove}
          />
        </>
      )}

      {planQuery.isError && (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          Couldn't load Focus. Retry shortly.
        </p>
      )}

      <AddFromMyTasksDialog
        open={addOpen}
        onClose={() => {
          setAddOpen(false);
          setTaskQuery('');
        }}
        tasks={tasksQuery.data?.items ?? []}
        loading={tasksQuery.isLoading || tasksQuery.isFetching}
        alreadyOnPlan={alreadyOnPlan}
        query={taskQuery}
        onQueryChange={setTaskQuery}
        onAdd={handleAdd}
      />
    </div>
  );
}

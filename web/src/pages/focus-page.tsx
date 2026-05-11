import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates, arrayMove } from '@dnd-kit/sortable';
import { Icon, VisuallyHidden } from '@/ui/atoms';
import { Button, EmptyState, PageSpinner, Skeleton } from '@/ui/primitives';
import { PageHeader } from '@/ui/layouts/page-header';
import { useAuth } from '@/core/hooks/use-auth';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useTasksForWorkspace } from '@/core/hooks/use-tasks';
import {
  useAddPlanItem,
  useCommitPlan,
  useDailyPlanPrLinks,
  useDailyPlanToday,
  useRemovePlanItem,
  useReorderPlan,
  useUpdatePlanItem,
} from '@/core/hooks/use-daily-plan';
import { useStartTimer, useStopTimer, useRunningTimer } from '@/core/hooks/use-timer';
import { usePrDashboard } from '@/core/hooks/use-pr-dashboard';
import { useMyGithubLogin } from '@/core/hooks/use-my-github-login';
import { useLinkPrMutation } from '@/core/hooks/use-pull-requests-link';
import { loadPrDashboardSettings } from '@/core/utils/pr-dashboard-settings';
import { isMyPr } from '@/core/utils/my-prs';
import { useToast } from '@/core/toast/toast-context';
import { FOCUS_LIST_DROPPABLE_ID, FocusList } from '@/ui/composites/focus/focus-list';
import { FocusFitStrip } from '@/ui/composites/focus/focus-fit-strip';
import { AddFromMyTasksDialog } from '@/ui/composites/focus/add-from-my-tasks-dialog';
import { PlanRail } from '@/ui/composites/focus/plan-rail';
import { DropPrChooserDialog } from '@/ui/composites/focus/drop-pr-chooser-dialog';
import { CreateTaskDialog } from '@/ui/composites/task/create-task-dialog';
import type { DailyPlanItemDto, DailyPlanItemStatus } from '@/core/types/daily-plan';
import type { Task } from '@/core/types/domain';

interface PendingPrChooser {
  prUrl: string;
  prTitle: string;
  prNumber: number;
}

export function FocusPage() {
  const { user } = useAuth();
  const { workspace } = useCurrentWorkspace();
  const wsUuid = workspace?.uuid;
  const navigate = useNavigate();
  const toast = useToast();

  const planQuery = useDailyPlanToday(wsUuid);
  const prLinksQuery = useDailyPlanPrLinks(wsUuid);
  const [taskQuery, setTaskQuery] = useState('');
  const tasksQuery = useTasksForWorkspace(
    wsUuid,
    {
      pageSize: 50,
      ...(taskQuery.trim() ? { q: taskQuery.trim() } : {}),
    },
    // Rail is always-mounted on /focus. Without a staleTime, every focus event
    // re-fires the 5-query workspace task pipeline.
    { staleTime: 30_000 },
  );
  const runningTimer = useRunningTimer(user?.uuid);

  const addItem = useAddPlanItem(wsUuid);
  const updateItem = useUpdatePlanItem(wsUuid);
  const removeItem = useRemovePlanItem(wsUuid);
  const reorderPlan = useReorderPlan(wsUuid);
  const commitPlan = useCommitPlan(wsUuid);
  const startTimer = useStartTimer();
  const stopTimer = useStopTimer();
  const linkPr = useLinkPrMutation();

  const prSettings = useMemo(() => loadPrDashboardSettings(), []);
  const prDashboard = usePrDashboard(prSettings.token, prSettings.entries);
  const myLoginQuery = useMyGithubLogin(prSettings.token);
  const myLogin = myLoginQuery.data ?? '';

  const [addOpen, setAddOpen] = useState(false);
  const [pendingPr, setPendingPr] = useState<PendingPrChooser | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [linkErrorMessage, setLinkErrorMessage] = useState<string | null>(null);
  const [liveMessage, setLiveMessage] = useState('');
  const liveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const announce = useCallback((message: string) => {
    setLiveMessage(message);
    if (liveTimerRef.current) clearTimeout(liveTimerRef.current);
    liveTimerRef.current = setTimeout(() => setLiveMessage(''), 1500);
  }, []);

  useEffect(() => {
    return () => {
      if (liveTimerRef.current) clearTimeout(liveTimerRef.current);
    };
  }, []);

  const dndAnnouncements = useMemo(
    () => ({
      onDragStart({ active }: { active: { id: string | number } }) {
        const id = String(active.id);
        if (id.startsWith('task:')) return 'Picked up task. Use arrow keys to move, Space to drop, Escape to cancel.';
        if (id.startsWith('pr:')) return 'Picked up pull request. Use arrow keys to move, Space to drop, Escape to cancel.';
        return 'Picked up plan item. Use arrow keys to reorder, Space to drop.';
      },
      onDragOver({ over }: { over: { id: string | number } | null }) {
        if (!over) return undefined;
        return String(over.id) === FOCUS_LIST_DROPPABLE_ID
          ? 'Over Focus list. Release to add.'
          : undefined;
      },
      onDragEnd({ over }: { over: { id: string | number } | null }) {
        return over ? 'Dropped.' : 'Drag cancelled.';
      },
      onDragCancel() {
        return 'Drag cancelled.';
      },
    }),
    [],
  );

  const plan = planQuery.data;
  const items: DailyPlanItemDto[] = plan?.items ?? [];

  const totalActuals = useMemo(
    () => items.reduce((s, i) => s + i.actualMinutes, 0),
    [items],
  );

  const alreadyOnPlanTaskUuids = useMemo(() => {
    const set = new Set<string>();
    for (const i of items) if (i.taskUuid) set.add(i.taskUuid);
    return set;
  }, [items]);

  const linksByTaskUuid = prLinksQuery.data?.linksByTaskUuid ?? {};
  const linkedTaskByPrUrl = useMemo(() => {
    const m = new Map<string, string>();
    for (const [taskUuid, urls] of Object.entries(linksByTaskUuid)) {
      for (const url of urls) m.set(url, taskUuid);
    }
    return m;
  }, [linksByTaskUuid]);

  const alreadyOnPlanPrUrls = useMemo(() => {
    const set = new Set<string>();
    for (const taskUuid of alreadyOnPlanTaskUuids) {
      const urls = linksByTaskUuid[taskUuid] ?? [];
      for (const u of urls) set.add(u);
    }
    return set;
  }, [alreadyOnPlanTaskUuids, linksByTaskUuid]);

  const myPrs = useMemo(() => {
    if (!prDashboard.data || !myLogin) return [];
    return prDashboard.data.prs.filter((p) => isMyPr(p, myLogin));
  }, [prDashboard.data, myLogin]);

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over) return;

      const planIds = items.map((i) => i.uuid);
      const isPlanItem = (id: string) => planIds.includes(id);
      const overId = String(over.id);
      const activeId = String(active.id);

      if (isPlanItem(activeId) && isPlanItem(overId)) {
        if (activeId === overId) return;
        const from = planIds.indexOf(activeId);
        const to = planIds.indexOf(overId);
        if (from < 0 || to < 0 || from === to) return;
        reorderPlan.mutate(arrayMove(planIds, from, to));
        return;
      }

      const isFocusTarget = overId === FOCUS_LIST_DROPPABLE_ID || isPlanItem(overId);
      if (!isFocusTarget) return;

      const data = active.data.current as
        | { kind: 'task'; taskUuid: string; taskTitle: string }
        | { kind: 'pr'; prUrl: string; prTitle: string; prNumber: number; linkedTaskUuid: string | null }
        | undefined;
      if (!data) return;

      if (data.kind === 'task') {
        try {
          const result = await addItem.mutateAsync({ taskUuid: data.taskUuid });
          const newItem = result.items[result.items.length - 1];
          announce(`Added ${data.taskTitle} to Focus`);
          toast.success(`Added "${data.taskTitle}" to Focus`, {
            label: 'Undo',
            onClick: () => removeItem.mutate(newItem.uuid),
          });
        } catch {
          // mutation onError already toasts
        }
        return;
      }
      if (data.linkedTaskUuid) {
        try {
          const result = await addItem.mutateAsync({ taskUuid: data.linkedTaskUuid });
          const newItem = result.items[result.items.length - 1];
          announce(`Added ${data.prTitle} to Focus`);
          toast.success(`Added "${data.prTitle}" to Focus · PR #${data.prNumber}`, {
            label: 'Undo',
            onClick: () => removeItem.mutate(newItem.uuid),
          });
        } catch {
          // mutation onError already toasts
        }
        return;
      }
      // Defer modal open one frame so dnd-kit's overlay teardown completes
      // before React renders the dialog — prevents a visual snap on PR drops.
      requestAnimationFrame(() => {
        setPendingPr({ prUrl: data.prUrl, prTitle: data.prTitle, prNumber: data.prNumber });
        setLinkErrorMessage(null);
      });
    },
    [items, reorderPlan, addItem, removeItem, toast, announce],
  );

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
  const handleStop = () => {
    if (runningTimer.data?.uuid) stopTimer.mutate(runningTimer.data.uuid);
  };
  const handleStatus = (item: DailyPlanItemDto, next: DailyPlanItemStatus) =>
    updateItem.mutate({ itemUuid: item.uuid, status: next });
  const handleTogglePrivate = (item: DailyPlanItemDto) =>
    updateItem.mutate({ itemUuid: item.uuid, isPrivate: !item.isPrivate });
  const handlePlannedMinutes = (itemUuid: string, next: number) =>
    updateItem.mutate({ itemUuid, plannedMinutes: next });
  const handleRemove = (item: DailyPlanItemDto) => removeItem.mutate(item.uuid);

  const handleMoveBy = (item: DailyPlanItemDto, delta: -1 | 1) => {
    const ids = items.map((i) => i.uuid);
    const idx = ids.indexOf(item.uuid);
    if (idx < 0) return;
    const next = idx + delta;
    if (next < 0 || next >= ids.length) return;
    reorderPlan.mutate(arrayMove(ids, idx, next));
  };

  const handleLinkExisting = async (task: Task) => {
    if (!pendingPr) return;
    try {
      await linkPr.mutateAsync({ taskUuid: task.uuid, url: pendingPr.prUrl });
      await addItem.mutateAsync({ taskUuid: task.uuid });
      toast.success(`Linked PR #${pendingPr.prNumber} to "${task.title}"`);
      setPendingPr(null);
    } catch (err) {
      setLinkErrorMessage((err as Error).message);
    }
  };

  const handleOpenCreator = () => {
    setCreateOpen(true);
  };

  const handleCreated = async (newTask: { uuid: string; title: string }) => {
    if (!pendingPr) {
      setCreateOpen(false);
      return;
    }
    try {
      await linkPr.mutateAsync({ taskUuid: newTask.uuid, url: pendingPr.prUrl });
      await addItem.mutateAsync({ taskUuid: newTask.uuid });
      toast.success(`Created "${newTask.title}" and linked PR #${pendingPr.prNumber}`);
    } catch (err) {
      toast.error((err as Error).message);
    }
    setCreateOpen(false);
    setPendingPr(null);
  };

  const railTasksLoading = tasksQuery.isLoading || tasksQuery.isFetching;
  const railTasks = tasksQuery.data?.items ?? [];
  const prSettingsConfigured = prSettings.entries.length > 0 && !!prSettings.token;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
      accessibility={{ announcements: dndAnnouncements }}
    >
      <VisuallyHidden role="status" aria-live="polite" aria-atomic="true">
        {liveMessage}
      </VisuallyHidden>
      <div className="mx-auto flex w-full max-w-6xl gap-6 xl:items-start">
        <div className="hidden xl:block">
          <PlanRail
            tasks={railTasks}
            prs={myPrs}
            tasksLoading={railTasksLoading}
            prsLoading={prDashboard.isLoading}
            tasksError={tasksQuery.error as Error | null}
            prsError={prDashboard.error}
            prSettingsConfigured={prSettingsConfigured}
            taskQuery={taskQuery}
            onTaskQueryChange={setTaskQuery}
            onConnectGithubClick={() => navigate('/pull-requests')}
            alreadyOnPlanTaskUuids={alreadyOnPlanTaskUuids}
            linkedTaskByPrUrl={linkedTaskByPrUrl}
            alreadyOnPlanPrUrls={alreadyOnPlanPrUrls}
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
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
                  className="whitespace-nowrap xl:hidden"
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
              description="Drag tasks or PRs from the rail, or use Add a task."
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
                onPlannedMinutesChange={handlePlannedMinutes}
                onStartTimer={handleStart}
                onStopTimer={handleStop}
                onTogglePrivate={handleTogglePrivate}
                onChangeStatus={handleStatus}
                onMoveBy={handleMoveBy}
                onRemove={handleRemove}
              />
            </>
          )}

          {planQuery.isError && (
            <p className="text-sm text-red-600 dark:text-red-400" role="alert">
              Couldn't load Focus. Retry shortly.
            </p>
          )}
        </div>
      </div>

      <AddFromMyTasksDialog
        open={addOpen}
        onClose={() => {
          setAddOpen(false);
          setTaskQuery('');
        }}
        tasks={tasksQuery.data?.items ?? []}
        loading={tasksQuery.isLoading || tasksQuery.isFetching}
        alreadyOnPlan={alreadyOnPlanTaskUuids}
        query={taskQuery}
        onQueryChange={setTaskQuery}
        onAdd={handleAdd}
      />

      {pendingPr && (
        <DropPrChooserDialog
          open={!createOpen}
          onClose={() => setPendingPr(null)}
          prTitle={pendingPr.prTitle}
          prNumber={pendingPr.prNumber}
          prUrl={pendingPr.prUrl}
          tasks={tasksQuery.data?.items ?? []}
          loading={tasksQuery.isLoading || tasksQuery.isFetching}
          query={taskQuery}
          onQueryChange={setTaskQuery}
          onLinkExisting={handleLinkExisting}
          onCreateNew={handleOpenCreator}
          pending={linkPr.isPending || addItem.isPending}
          errorMessage={linkErrorMessage}
        />
      )}

      <CreateTaskDialog
        open={createOpen}
        onOpenChange={(o) => {
          setCreateOpen(o);
        }}
        initialTitle={pendingPr?.prTitle}
        initialDescription={pendingPr ? `Linked PR: ${pendingPr.prUrl}` : undefined}
        onCreated={handleCreated}
      />
    </DndContext>
  );
}

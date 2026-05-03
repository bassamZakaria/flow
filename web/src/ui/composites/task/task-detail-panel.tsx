import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Icon } from '@/ui/atoms';
import { LifecycleStepStatus, Task, TaskLifecycleStep, TaskOverallStatus, TaskPriority, User, externalTaskUrl } from '@/core/types/domain';
import { WorkflowStepBehavior } from '@/core/types/workflow';
import { workflowsApi } from '@/core/api/endpoints/workflows.api';
import { useQuery } from '@tanstack/react-query';
import { UpdateTaskBody } from '@/core/api/endpoints/tasks.api';
import { Badge } from '../../primitives/badge';
import {
  displayStatus,
  formatDate,
  formatDuration,
  formatTaskNumber,
  humanizeStatus,
  lifecycleStepColor,
  parseDurationToMinutes,
  priorityColor,
  statusColor,
} from '@/core/utils/formatters';
import { useLifecycleSteps, useLifecycleTransition, useStartLifecycleStep, useUpdateLifecycleStep } from '@/core/hooks/use-lifecycle';
import { useAddWatcher, useCreateTask, useRemoveWatcher, useSubtasks, useTask, useUpdateTask, useWatchers } from '@/core/hooks/use-tasks';
import { usePullRequests, useAddPullRequest, useRemovePullRequest } from '@/core/hooks/use-pull-requests';
import { useUsers } from '@/core/hooks/use-users';
import { useRunningTimer, useStartTimer, useStopTimer } from '@/core/hooks/use-timer';
import { useAuth } from '@/core/hooks/use-auth';
import { useClickOutside } from '@/core/hooks/use-click-outside';
import { useFeatureFlags } from '@/core/hooks/use-feature-flags';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import { useWorkspacePermissions } from '@/core/hooks/use-permissions';
import { PermissionKey } from '@/core/types/permission';
import { useProjectWorkflowAssignment } from '@/core/hooks/use-project-workflow';
import { computeOrderedSteps } from '@/core/utils/workflow-order';
import { SideSheet, Button, Select, Input, Menu, MenuItem } from '@/ui/primitives';
import { useConfirm } from '@/ui/composites/shared/confirm-dialog';
import { Avatar } from '../../primitives/avatar';
import { AssigneePicker } from './assignee-picker';
import { AttachmentsSection } from './attachments-section';
import { TimerControl } from './timer-control';
import { RemindersSection } from './reminders-section';
import {
  DateField,
  FieldLabel,
  FieldRow,
  PriorityChip,
  dueDateIconColor,
  dueDateTextColor,
  priorityIconColor,
} from '../shared/form-fields';
import { ChecklistSection } from './checklist-section';
import { RelationshipsSection } from './relationships-section';
import { DependenciesSection } from './dependencies-section';
import { CommentsSection } from './comments-section';
import { ActivitySection } from './activity-section';
import { Markdown } from '../shared/markdown';
import { RichTextEditor } from '../shared/rich-text-editor';
import { PhaseSection } from './phase-section';
import { LifecycleFlowChart } from './lifecycle-flow-chart';
import { MarkDeployedDialog } from './mark-deployed-dialog';
import { DetailSection } from './detail-section';

type LifecycleView = 'list' | 'canvas';
const LIFECYCLE_VIEW_KEY = 'flow.task-lifecycle-view';

interface Props {
  task: Task | null;
  projectKey: string;
  projectUuid?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Step to the previous/next task in the parent's filtered+sorted view. */
  onNavigate?: (direction: 'prev' | 'next') => void;
  /** Position indicator like "12 of 60" — rendered in the header. */
  navHint?: string;
}

export function TaskDetailPanel({ task: taskProp, projectKey, projectUuid, open, onOpenChange, onNavigate, navHint }: Props) {
  const flags = useFeatureFlags();
  // Subscribe to the live single-task cache so mutations reflect in the panel
  // without a hard refresh. The parent passes in a snapshot (taskProp) from
  // its list query — we use that as the initial paint and prefer the live
  // query value once it lands.
  const { data: liveTask } = useTask(taskProp?.uuid);
  const task: Task | null = liveTask ?? taskProp;
  const { data: lifecycle } = useLifecycleSteps(task?.uuid);
  const { data: workflowTree } = useQuery({
    queryKey: ['workflow-version', task?.workflowVersionUuid],
    queryFn: () => workflowsApi.getTree(task!.workflowVersionUuid!),
    enabled: !!task?.workflowVersionUuid,
  });
  const stepByUuid = Object.fromEntries(
    (workflowTree?.steps ?? []).map((s) => [s.uuid, s]),
  );
  const phaseByUuid = Object.fromEntries(
    (workflowTree?.phases ?? []).map((p) => [p.uuid, p]),
  );
  const isEpic = task?.type === 'EPIC';
  const { data: subtasks } = useSubtasks(isEpic ? task?.uuid : undefined);
  const updateTask = useUpdateTask();
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];
  const { user: authUser } = useAuth();
  const timerUserUuid = authUser?.uuid;

  const { data: runningTimer } = useRunningTimer(timerUserUuid);
  const startTimer = useStartTimer();
  const stopTimer = useStopTimer();
  const isTimerForThisTask = runningTimer && task && runningTimer.taskId === task.id;

  const { workspace } = useCurrentWorkspace();
  const { data: wsMembers } = useWorkspaceMembers(workspace?.uuid);
  const currentMember = wsMembers?.find((m) => m.user?.uuid === authUser?.uuid);
  const { can } = useWorkspacePermissions(workspace?.uuid, currentMember?.role);
  const canOverride = can(PermissionKey.WorkflowsManage);

  const { data: projectAssignment } = useProjectWorkflowAssignment(projectUuid);
  const enforced = projectAssignment?.workflow?.enforceConnections === true;

  const currentStepUuid = lifecycle?.currentStepUuid ?? null;

  const reachable = useMemo(() => {
    if (!workflowTree || !currentStepUuid) return new Set<string>();
    const ordered = computeOrderedSteps(workflowTree);
    const idx = ordered.findIndex((s) => s.uuid === currentStepUuid);
    const set = new Set<string>();
    if (idx >= 0 && idx < ordered.length - 1) set.add(ordered[idx + 1].uuid);
    for (const c of workflowTree.connections) {
      if (c.fromStepUuid === currentStepUuid) set.add(c.toStepUuid);
    }
    return set;
  }, [workflowTree, currentStepUuid]);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState('');
  const [activeTab, setActiveTab] = useState<'comments' | 'activity'>('comments');
  const [showDeployDialog, setShowDeployDialog] = useState(false);
  const [layout, setLayout] = useState<'stacked' | 'split'>(() => {
    if (typeof window === 'undefined') return 'split';
    // New default: split (lifecycle on the right). Honor an explicit override.
    const stored = window.localStorage.getItem('flow.taskDetailLayout');
    return stored === 'stacked' ? 'stacked' : 'split';
  });
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem('flow.taskDetailLayout', layout);
  }, [layout]);
  const [lifecycleView, setLifecycleView] = useState<LifecycleView>(() => {
    if (typeof window === 'undefined') return 'canvas';
    const stored = window.localStorage.getItem(LIFECYCLE_VIEW_KEY);
    return stored === 'list' ? 'list' : 'canvas';
  });
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(LIFECYCLE_VIEW_KEY, lifecycleView);
  }, [lifecycleView]);

  const originalDescription = task?.description ?? '';
  const hasUnsavedDescription = editingDesc && descDraft !== originalDescription;
  const location = useLocation();
  const pathRef = useRef(location.pathname);
  const confirm = useConfirm();

  useEffect(() => {
    if (!hasUnsavedDescription) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsavedDescription]);

  useEffect(() => {
    if (location.pathname === pathRef.current) return;
    const oldPath = pathRef.current;
    pathRef.current = location.pathname;
    if (!hasUnsavedDescription) return;
    confirm({
      title: 'Unsaved changes',
      message: 'You have unsaved changes to the description. Leave anyway?',
      confirmLabel: 'Leave',
      cancelLabel: 'Stay',
      danger: true,
    }).then((leave) => {
      if (!leave) {
        pathRef.current = oldPath;
        window.history.pushState(null, '', oldPath);
        return;
      }
      setEditingDesc(false);
    });
  }, [location.pathname, hasUnsavedDescription, confirm]);

  if (!task) return null;

  function saveTitle() {
    if (titleDraft.trim() && titleDraft.trim() !== task!.title) {
      updateTask.mutate({ uuid: task!.uuid, patch: { title: titleDraft.trim() } });
    }
    setEditingTitle(false);
  }

  function cancelTitle() {
    setTitleDraft(task!.title);
    setEditingTitle(false);
  }

  function saveDesc() {
    updateTask.mutate({ uuid: task!.uuid, patch: { description: descDraft } });
    setEditingDesc(false);
  }

  const allSteps: TaskLifecycleStep[] = (lifecycle?.phases ?? []).flatMap((p) => p.steps);
  const doneSteps = allSteps.filter((s) => s.status === 'DONE').length;
  const totalSteps = allSteps.length;
  // Derive the task estimate from lifecycle step estimates so edits to a step
  // reflect in the task's total immediately (without waiting for the server
  // round-trip to refresh task.estimatedTotalMinutes). Falls back to the
  // server value when lifecycle hasn't loaded yet.
  const lifecycleEstimate = allSteps.reduce(
    (sum, s) => sum + (s.estimatedMinutes ?? 0),
    0,
  );
  const displayedEstimate = lifecycle ? lifecycleEstimate : task.estimatedTotalMinutes;
  // Total logged time across all lifecycle steps (sum of step.timeSpentMinutes).
  const loggedMinutes = allSteps.reduce(
    (sum, s) => sum + (s.timeSpentMinutes ?? 0),
    0,
  );

  const lifecycleBlock =
    !isEpic && lifecycle ? (
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Lifecycle
          </span>
          <div className="flex items-center gap-2">
            <div
              className="inline-flex overflow-hidden rounded-md border border-slate-200 dark:border-slate-700"
              role="tablist"
              aria-label="Lifecycle view"
            >
              <button
                type="button"
                role="tab"
                aria-selected={lifecycleView === 'canvas'}
                data-cy="lifecycle-view-canvas"
                onClick={() => setLifecycleView('canvas')}
                className={`px-2 py-1 text-[11px] font-medium transition-colors ${
                  lifecycleView === 'canvas'
                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300'
                    : 'text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                Canvas
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={lifecycleView === 'list'}
                data-cy="lifecycle-view-list"
                onClick={() => setLifecycleView('list')}
                className={`border-l border-slate-200 px-2 py-1 text-[11px] font-medium transition-colors dark:border-slate-700 ${
                  lifecycleView === 'list'
                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300'
                    : 'text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                List
              </button>
            </div>
            <span className="text-xs text-slate-400">
              {doneSteps}/{totalSteps} steps
            </span>
            {(lifecycle.cycleCount ?? 0) > 0 && (
              <span
                className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                title="Number of times this task looped back via a workflow connection"
              >
                <Icon name="RotateCcw" size="xs" />
                {lifecycle.cycleCount} cycle{lifecycle.cycleCount === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </div>
        {lifecycleView === 'canvas' ? (
          <LifecycleFlowChart lifecycle={lifecycle} workflowTree={workflowTree} />
        ) : (
        <div className="space-y-2">
          {lifecycle.phases.map((phase) => {
            const phaseInfo = phaseByUuid[phase.phaseUuid];
            const phaseName = phase.phaseName ?? phaseInfo?.name ?? phase.phaseUuid;
            const phaseStepDefs = phase.steps.map((s) => stepByUuid[s.workflowStepUuid]).filter(Boolean);
            const hasTerminalStep = phaseStepDefs.some((s) => s.behaviorKind === WorkflowStepBehavior.Terminal);
            const isDevPhase = phaseStepDefs.some((s) => s.behaviorKind === WorkflowStepBehavior.Plain);
            return (
            <PhaseSection
              key={phase.phaseUuid}
              phase={phase}
              phaseName={phaseName}
              phaseColor={phaseInfo?.color ? undefined : undefined}
              taskUuid={task.uuid}
              isCurrentPhase={phase.phaseUuid === lifecycle.currentPhaseUuid}
              isDevPhase={isDevPhase}
              renderStep={(step) => {
                const stepDef = stepByUuid[step.workflowStepUuid];
                return (
                  <LifecycleStepRow
                    step={step}
                    taskUuid={task.uuid}
                    stepName={step.workflowStepName || stepDef?.name || step.workflowStepUuid}
                    isPendingStep={stepDef?.behaviorKind === WorkflowStepBehavior.Gate}
                    isTerminalStep={stepDef?.behaviorKind === WorkflowStepBehavior.Terminal}
                    deployedVersion={task.deployedVersion ?? null}
                    deployedAt={task.deployedAt ?? null}
                    enforced={enforced}
                    reachable={reachable}
                    currentStepUuid={currentStepUuid}
                    workflowTree={workflowTree}
                    canOverride={canOverride}
                  />
                );
              }}
              footer={
                hasTerminalStep && phase.steps.some(
                  (s) => stepByUuid[s.workflowStepUuid]?.behaviorKind === WorkflowStepBehavior.Terminal && s.workflowStepUuid === currentStepUuid,
                )
                  ? (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => setShowDeployDialog(true)}
                      className="whitespace-nowrap shrink-0"
                      data-cy="mark-deployed-button"
                    >
                      Mark Deployed
                    </Button>
                  )
                  : undefined
              }
            />
            );
          })}
        </div>
        )}
      </div>
    ) : null;

  const isSplit = layout === 'split' && !!lifecycleBlock;

  return (
    <SideSheet
      open={open}
      onOpenChange={onOpenChange}
      onNavigate={onNavigate}
      width={1400}
      headerRight={
        navHint ? (
          <span
            className="hidden whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-inset ring-slate-200 sm:inline-block dark:text-slate-400 dark:ring-slate-700"
            title="Use j/k or ↑/↓ to navigate"
          >
            {navHint}
          </span>
        ) : null
      }
      title={
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            data-cy="task-key"
            className="rounded-md bg-brand-50 px-2 py-0.5 font-mono text-xs font-semibold tracking-wide text-brand-700 ring-1 ring-inset ring-brand-200/60 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-400/20"
          >
            {formatTaskNumber(projectKey, task.taskNumber)}
          </span>
          <span
            data-cy="task-type"
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ring-1 ring-inset ${
              isEpic
                ? 'bg-purple-50 text-purple-700 ring-purple-200/60 dark:bg-purple-500/15 dark:text-purple-300 dark:ring-purple-400/20'
                : 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-700/60 dark:text-slate-300 dark:ring-slate-600'
            }`}
          >
            {isEpic ? 'Epic' : 'Task'}
          </span>
          <PriorityChip
            value={task.priority}
            dataCy="task-priority"
            onChange={(next) => updateTask.mutate({ uuid: task.uuid, patch: { priority: next } })}
          />
          <label className="relative flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs transition-colors hover:bg-slate-100 dark:hover:bg-slate-700/60">
            <span className={`font-medium ${statusColor(task.overallStatus as string)}`}>
              {humanizeStatus(task.overallStatus as string)}
            </span>
            <Select
              data-cy="task-overall-status"
              value={task.overallStatus as string}
              onChange={(e) =>
                updateTask.mutate({
                  uuid: task.uuid,
                  patch: { overallStatus: e.target.value } as UpdateTaskBody,
                })
              }
              aria-label="Overall status"
              className="absolute inset-0 cursor-pointer border-0 bg-transparent opacity-0"
            >
              <option value={TaskOverallStatus.Todo}>Todo</option>
              <option value={TaskOverallStatus.Active}>Active</option>
              <option value={TaskOverallStatus.Done}>Done</option>
              <option value={TaskOverallStatus.Cancelled}>Cancelled</option>
            </Select>
          </label>
          {(() => {
            const href = externalTaskUrl(task);
            if (!href) return null;
            const label = task.externalSource === 'clickup' ? 'Open in ClickUp' : 'Open external task';
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                title={label}
                aria-label={label}
                data-cy="task-external-link"
                className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-slate-500 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 hover:text-slate-700 dark:text-slate-400 dark:ring-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Icon name="ExternalLink" className="h-3 w-3" />
                {task.externalSource === 'clickup' ? 'ClickUp' : 'External'}
              </a>
            );
          })()}
        </div>
      }
    >
      <div
        className={
          isSplit
            ? 'grid gap-4 p-4 sm:p-5 xl:grid-cols-[minmax(0,1.6fr)_1px_minmax(0,1fr)]'
            : 'space-y-4 p-4 sm:p-5'
        }
      >
        <div className="space-y-4 min-w-0">

          {/* ── Title (ClickUp-style — key lives in the header) ── */}
          <div>
            {editingTitle ? (
              <div className="flex items-center gap-2">
                <Input
                  data-cy="task-title-input"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={(e) => {
                    const next = e.relatedTarget as HTMLElement | null;
                    if (next?.dataset?.cy === 'task-title-cancel' || next?.dataset?.cy === 'task-title-save') return;
                    saveTitle();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveTitle();
                    if (e.key === 'Escape') cancelTitle();
                  }}
                  autoFocus
                  className="text-2xl font-semibold"
                />
                <Button
                  data-cy="task-title-save"
                  size="sm"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={saveTitle}
                >
                  Save
                </Button>
                <Button
                  data-cy="task-title-cancel"
                  size="sm"
                  variant="ghost"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={cancelTitle}
                >
                  Cancel
                </Button>
                {!isEpic && (
                  <TimerControl
                    taskId={task.id}
                    taskUuid={task.uuid}
                    userUuid={timerUserUuid}
                    runningTimer={isTimerForThisTask ? runningTimer! : null}
                    onStart={(params) => startTimer.mutate(params)}
                    onStop={(uuid) => stopTimer.mutate(uuid)}
                    startPending={startTimer.isPending}
                    stopPending={stopTimer.isPending}
                  />
                )}
                {lifecycleBlock && (
                  <LayoutToggle layout={layout} onChange={setLayout} />
                )}
              </div>
            ) : (
              <div className="flex items-start gap-2 min-w-0">
                <h2
                  data-cy="task-title"
                  className="flex-1 min-w-0 break-words cursor-pointer text-2xl font-semibold leading-tight text-slate-900 hover:text-brand dark:text-white dark:hover:text-brand-400"
                  onClick={() => { setTitleDraft(task.title); setEditingTitle(true); }}
                >
                  {task.title}
                </h2>
                {!isEpic && (
                  <TimerControl
                    taskId={task.id}
                    taskUuid={task.uuid}
                    userUuid={timerUserUuid}
                    runningTimer={isTimerForThisTask ? runningTimer! : null}
                    onStart={(params) => startTimer.mutate(params)}
                    onStop={(uuid) => stopTimer.mutate(uuid)}
                    startPending={startTimer.isPending}
                    stopPending={stopTimer.isPending}
                  />
                )}
                {lifecycleBlock && (
                  <LayoutToggle layout={layout} onChange={setLayout} />
                )}
              </div>
            )}
          </div>

        {/* ── Properties (ClickUp-style label + value grid) ── */}
        <div className="space-y-1 text-xs">
          {/* Dates — two columns */}
          <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
            <div className="grid grid-cols-[90px_1fr] items-center gap-x-2">
              <FieldLabel icon={<Icon name="Calendar" size={12} />}>Start date</FieldLabel>
              <FieldRow>
                <DateField
                  value={task.startDate}
                  placeholder="Set start date"
                  onChange={(next) =>
                    updateTask.mutate({ uuid: task.uuid, patch: { startDate: next } })
                  }
                />
              </FieldRow>
            </div>
            <div className="grid grid-cols-[90px_1fr] items-center gap-x-2">
              <FieldLabel icon={<Icon name="CalendarClock" size={12} className={dueDateIconColor(task.dueDate)} />}>
                Due date
              </FieldLabel>
              <FieldRow>
                <DateField
                  value={task.dueDate}
                  placeholder="Set due date"
                  onChange={(next) =>
                    updateTask.mutate({ uuid: task.uuid, patch: { dueDate: next } })
                  }
                  valueClassName={dueDateTextColor(task.dueDate)}
                  suffix={
                    task.originalDueDate && task.dueDate && task.originalDueDate !== task.dueDate ? (
                      <SlippageIndicator original={task.originalDueDate} current={task.dueDate} />
                    ) : null
                  }
                />
              </FieldRow>
            </div>
          </div>

          {/* Estimate + Tracked — two columns */}
          <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
            <div className="grid grid-cols-[90px_1fr] items-center gap-x-2">
              <FieldLabel
                icon={<Icon name="Hourglass" size={12} />}
                title="Sum of non-pending lifecycle step estimates"
              >
                Estimate
              </FieldLabel>
              <FieldRow>
                <span data-cy="task-estimate-total" className="font-medium text-slate-700 dark:text-slate-200">
                  {formatDuration(displayedEstimate)}
                </span>
              </FieldRow>
            </div>
            <div className="grid grid-cols-[90px_1fr] items-center gap-x-2">
              <FieldLabel icon={<Icon name="Clock" size={12} className={loggedMinutes > 0 ? 'text-blue-500' : undefined} />}>
                Tracked
              </FieldLabel>
              <FieldRow>
                <span data-cy="task-logged-total" className="font-medium text-slate-700 dark:text-slate-200">
                  {formatDuration(loggedMinutes)}
                </span>
                {displayedEstimate > 0 && loggedMinutes > 0 && (
                  <span
                    className={`ml-2 text-xs ${
                      loggedMinutes > displayedEstimate ? 'text-red-500' : 'text-slate-400'
                    }`}
                  >
                    {Math.round((loggedMinutes / displayedEstimate) * 100)}%
                  </span>
                )}
              </FieldRow>
            </div>
          </div>

          {/* Assignees — union of non-pending lifecycle step assignees */}
          <div className="grid grid-cols-[90px_1fr] items-center gap-x-2">
            <FieldLabel icon={<Icon name="Users" size={12} />}>Assignees</FieldLabel>
            <FieldRow>
              {(() => {
                const list = task.assignees ?? (task.assignee ? [task.assignee] : []);
                if (list.length === 0) {
                  return <span className="text-xs text-slate-400">Assign via lifecycle steps below</span>;
                }
                return (
                  <span className="flex items-center gap-2 flex-wrap">
                    {list.map((u) => (
                      <span
                        key={u.uuid}
                        className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                        title={`${u.firstName} ${u.lastName}`}
                      >
                        <Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatarUrl} size="sm" />
                        <span className="truncate max-w-[140px]">{u.firstName} {u.lastName}</span>
                      </span>
                    ))}
                  </span>
                );
              })()}
            </FieldRow>
          </div>
        </div>

        {/* ── Description ── */}
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Description</div>
          {editingDesc ? (
            <div className="mt-1" data-cy="task-description-input">
              <RichTextEditor
                value={descDraft}
                onChange={setDescDraft}
                autoFocus
                placeholder="Add a description..."
                taskUuid={task.uuid}
              />
              <div className="mt-2 flex gap-2">
                <Button data-cy="task-description-save" size="sm" onClick={saveDesc}>Save</Button>
                <Button data-cy="task-description-cancel" size="sm" variant="ghost" onClick={() => setEditingDesc(false)}>Cancel</Button>
              </div>
            </div>
          ) : (
            <div
              data-cy="task-description-view"
              className="mt-1 min-h-[28px] cursor-pointer rounded border border-transparent p-1 text-sm text-slate-700 hover:border-slate-200 hover:bg-slate-50 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700/50"
              onClick={() => { setDescDraft(task.description ?? ''); setEditingDesc(true); }}
            >
              {task.description ? <Markdown content={task.description} /> : <span className="text-slate-400 text-xs">Add description...</span>}
            </div>
          )}
        </div>

        {/* ── Lifecycle (stacked mode) ── */}
        {!isSplit && lifecycleBlock}

        {isEpic && task && <SubtaskSection task={task} projectKey={projectKey} projectUuid={projectUuid} />}

        {/* ── Details accordion ── */}
        <div className="space-y-1">
          <PullRequestsSection taskUuid={task.uuid} />
          <RelationshipsSection taskUuid={task.uuid} projectUuid={projectUuid} projectKey={projectKey} />
          <DependenciesSection taskUuid={task.uuid} projectUuid={projectUuid} projectKey={projectKey} />
          {flags.watchersEnabled && <WatchersSection taskUuid={task.uuid} users={users} assignees={task.assignees ?? (task.assignee ? [task.assignee] : [])} />}
          {flags.checklistsEnabled && <ChecklistSection taskUuid={task.uuid} />}
          {flags.attachmentsEnabled && <AttachmentsSection taskUuid={task.uuid} />}
          <RemindersSection taskUuid={task.uuid} />
        </div>

        {/* ── Comments / Activity ── */}
        <div>
          <div className="flex gap-1 border-b border-slate-200 dark:border-slate-700">
            {([
              { key: 'comments' as const, label: 'Comments', icon: <Icon name="MessageSquare" size={14} /> },
              { key: 'activity' as const, label: 'Activity', icon: <Icon name="Activity" size={14} /> },
            ]).map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                  activeTab === tab.key
                    ? 'border-brand-500 text-brand-600 dark:border-brand-400 dark:text-brand-400'
                    : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>
          <div className="pt-5">
            {activeTab === 'comments' && <CommentsSection taskUuid={task.uuid} />}
            {activeTab === 'activity' && <ActivitySection taskId={task.id} />}
          </div>
        </div>
        </div>
        {isSplit && (
          <>
            <div className="hidden bg-slate-200 xl:block dark:bg-slate-700" aria-hidden />
            <div className="min-w-0 xl:pl-2">{lifecycleBlock}</div>
          </>
        )}
      </div>
      {task && (
        <MarkDeployedDialog
          taskUuid={task.uuid}
          open={showDeployDialog}
          onClose={() => setShowDeployDialog(false)}
        />
      )}
    </SideSheet>
  );
}

function LifecycleStepRow({ step, taskUuid, stepName, isPendingStep, isTerminalStep, deployedVersion, deployedAt, enforced, reachable, currentStepUuid, workflowTree, canOverride }: {
  step: TaskLifecycleStep;
  taskUuid: string;
  stepName: string;
  isPendingStep: boolean;
  isTerminalStep: boolean;
  deployedVersion?: string | null;
  deployedAt?: string | null;
  enforced: boolean;
  reachable: Set<string>;
  currentStepUuid: string | null;
  workflowTree: import('@/core/types/workflow').WorkflowVersionTree | undefined;
  canOverride: boolean;
}) {
  const transition = useLifecycleTransition();
  const updateStep = useUpdateLifecycleStep();
  const startStep = useStartLifecycleStep();
  const [editingEstimate, setEditingEstimate] = useState(false);
  const [estimateDraft, setEstimateDraft] = useState('');

  const isActive = step.status === LifecycleStepStatus.Active;
  const isDone = step.status === LifecycleStepStatus.Done;
  const isSkipped = step.status === LifecycleStepStatus.Skipped;
  const isCurrent = step.workflowStepUuid === currentStepUuid;
  const isTodoCurrent = isCurrent && step.status === LifecycleStepStatus.Todo;

  function onGoTo(toStepUuid: string, opts: { override?: boolean } = {}) {
    transition.mutate({ taskUuid, toStep: toStepUuid, override: opts.override === true });
  }

  function onStart() {
    startStep.mutate({ stepUuid: step.uuid });
  }

  function saveEstimate() {
    const trimmed = estimateDraft.trim();
    if (trimmed === '') {
      updateStep.mutate({ stepUuid: step.uuid, estimatedMinutes: 0 });
      setEditingEstimate(false);
      return;
    }
    const mins = parseDurationToMinutes(trimmed);
    if (mins !== null) {
      updateStep.mutate({ stepUuid: step.uuid, estimatedMinutes: mins });
    }
    setEditingEstimate(false);
  }

  function renderGoHereButton() {
    // Hide on the current row (whether started or not — see Start button instead)
    // and on the terminal step (only reachable via Mark Deployed).
    if (isCurrent || isTerminalStep) return null;
    if (!enforced) {
      return (
        <button
          onClick={() => onGoTo(step.workflowStepUuid)}
          disabled={transition.isPending}
          className="shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-xs text-brand-600 hover:bg-brand-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent dark:text-brand-400 dark:hover:bg-brand-900/30 dark:disabled:text-slate-500"
        >
          {isDone || isSkipped ? 'Reopen' : 'Go here'}
        </button>
      );
    }
    if (reachable.has(step.workflowStepUuid)) {
      const explicit = workflowTree?.connections.find(
        (c) => c.fromStepUuid === currentStepUuid && c.toStepUuid === step.workflowStepUuid,
      );
      const label = explicit?.label ?? (isDone || isSkipped ? 'Reopen' : 'Go here');
      return (
        <button
          onClick={() => onGoTo(step.workflowStepUuid)}
          disabled={transition.isPending}
          className="shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-xs text-brand-600 hover:bg-brand-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent dark:text-brand-400 dark:hover:bg-brand-900/30 dark:disabled:text-slate-500"
        >
          {label}
        </button>
      );
    }
    if (canOverride) {
      return (
        <Menu trigger={
          <button className="shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-xs text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700">
            More
          </button>
        }>
          <MenuItem onClick={() => onGoTo(step.workflowStepUuid, { override: true })}>
            Force move (admin)
          </MenuItem>
        </Menu>
      );
    }
    return null;
  }

  return (
    <div
      className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors ${
        isCurrent
          ? 'bg-brand-50 border border-brand-200 dark:bg-brand-900/20 dark:border-brand-800'
          : 'hover:bg-slate-50 dark:hover:bg-slate-800'
      } ${isSkipped ? 'opacity-40' : ''}`}
    >
      <div className="w-5 shrink-0 text-center">
        {isDone && <Icon name="CheckCircle2" size={16} className="text-green-500" />}
        {isActive && <Icon name="Circle" size={16} className="text-brand-500 fill-brand-500" />}
        {isSkipped && <Icon name="X" size={16} className="text-slate-400" />}
        {step.status === LifecycleStepStatus.Todo && (
          <Icon
            name="Circle"
            size={16}
            className={isTodoCurrent ? 'text-brand-500' : 'text-slate-300 dark:text-slate-600'}
          />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <span className={`${isPendingStep ? 'text-slate-500 dark:text-slate-400 italic' : 'text-slate-900 dark:text-white'} ${isCurrent ? 'font-semibold' : ''}`}>
          {stepName}
        </span>
        {(step.attemptNumber ?? 1) > 1 && (
          <span
            className="ml-1.5 inline-flex items-center rounded-full bg-amber-100 px-1.5 py-0 text-[10px] font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
            title={`Reopened ${(step.attemptNumber ?? 1) - 1} time(s)`}
          >
            ×{step.attemptNumber}
          </span>
        )}
        {isTerminalStep && isDone && deployedVersion && (
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {deployedVersion}
            {deployedAt ? ` · ${formatDate(deployedAt)}` : ''}
          </div>
        )}
      </div>

      {!isPendingStep && !isTerminalStep && (
        editingEstimate ? (
          <Input
            data-cy="lifecycle-step-estimate-input"
            type="text"
            inputMode="text"
            autoFocus
            value={estimateDraft}
            onChange={(e) => setEstimateDraft(e.target.value)}
            onBlur={saveEstimate}
            onKeyDown={(e) => { if (e.key === 'Enter') saveEstimate(); if (e.key === 'Escape') setEditingEstimate(false); }}
            className="h-7 w-20 shrink-0 px-1.5 py-0.5 text-xs"
            placeholder="5h 30m"
            title="Formats: 5m, 5h, 5h30m, 1d 2h 30m (1d = 8h, 1w = 5d)"
          />
        ) : (
          <button
            data-cy="lifecycle-step-estimate-button"
            onClick={() => {
              setEstimateDraft(step.estimatedMinutes ? formatDuration(step.estimatedMinutes) : '');
              setEditingEstimate(true);
            }}
            className="shrink-0 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
            title="Click to set estimate — e.g. 5m, 5h, 5h30m, 1d 2h"
          >
            <Icon name="Hourglass" size={10} className="mr-0.5 inline" />
            {step.estimatedMinutes ? formatDuration(step.estimatedMinutes) : 'Est.'}
          </button>
        )
      )}

      {step.timeSpentMinutes > 0 && (
        <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400" title="Time spent">
          <Icon name="Clock" size={10} className="mr-0.5 inline" />{formatDuration(step.timeSpentMinutes)}
        </span>
      )}

      {!isPendingStep && (
        <LifecycleStepAssigneePicker
          step={step}
          onPick={(userUuid) => updateStep.mutate({ stepUuid: step.uuid, assigneeUuid: userUuid })}
          disabled={updateStep.isPending}
        />
      )}

      {isTodoCurrent && !isTerminalStep && (
        <button
          data-cy="lifecycle-step-start-button"
          onClick={onStart}
          disabled={startStep.isPending}
          className="shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent dark:text-emerald-400 dark:hover:bg-emerald-900/30 dark:disabled:text-slate-500"
          title="Start working on this step (mark as in progress)"
        >
          Start
        </button>
      )}

      {renderGoHereButton()}

      {isActive && !isTerminalStep && (
        <Badge tone="bg-brand-100 text-brand-700">In progress</Badge>
      )}
      {isTodoCurrent && !isTerminalStep && (
        <Badge tone="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">Todo</Badge>
      )}

    </div>
  );
}

function PullRequestsSection({ taskUuid }: { taskUuid: string }) {
  const { data: prs } = usePullRequests(taskUuid);
  const addPr = useAddPullRequest();
  const removePr = useRemovePullRequest();
  const [showAdd, setShowAdd] = useState(false);
  const [prUrl, setPrUrl] = useState('');

  const prList = prs ?? [];

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!prUrl.trim()) return;
    addPr.mutate({ taskUuid, url: prUrl.trim() }, {
      onSuccess: () => { setPrUrl(''); setShowAdd(false); },
    });
  }

  const statusIcon = (status: string) => {
    switch (status) {
      case 'MERGED': return <Icon name="CheckCircle2" size={14} className="text-purple-500" />;
      case 'CLOSED': return <Icon name="X" size={14} className="text-red-500" />;
      default: return <Icon name="GitPullRequest" size={14} className="text-green-500" />;
    }
  };

  return (
    <DetailSection
      icon="GitPullRequest"
      title="Pull Requests"
      count={prList.length}
      action={
        <Button size="sm" variant="ghost" onClick={() => setShowAdd(!showAdd)}>
          <Icon name="Plus" size={14} /> Link
        </Button>
      }
    >
      {showAdd && (
        <form onSubmit={handleAdd} className="mb-2 flex gap-2">
          <Input
            data-cy="pr-url-input"
            value={prUrl}
            onChange={(e) => setPrUrl(e.target.value)}
            placeholder="https://github.com/org/repo/pull/123"
            className="h-8 flex-1 text-xs"
            autoFocus
          />
          <Button size="sm" type="submit" disabled={addPr.isPending || !prUrl.trim()}>Link</Button>
        </form>
      )}

      {prList.length > 0 && (
        <ul className="space-y-1">
          {prList.map((pr) => (
            <li key={pr.uuid} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">
              {statusIcon(pr.status)}
              <a
                href={pr.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 truncate text-brand-600 hover:underline dark:text-brand-400"
              >
                {pr.title || `${pr.repo}#${pr.number}`}
              </a>
              <span className="shrink-0 text-xs text-slate-400">#{pr.number}</span>
              {pr.author && <span className="shrink-0 text-xs text-slate-400">@{pr.author}</span>}
              <Badge tone={
                pr.status === 'MERGED' ? 'bg-purple-100 text-purple-700' :
                pr.status === 'CLOSED' ? 'bg-red-100 text-red-700' :
                'bg-green-100 text-green-700'
              }>
                {pr.status}
              </Badge>
              <button
                onClick={() => removePr.mutate(pr.uuid)}
                className="shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20"
              >
                <Icon name="Trash2" size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </DetailSection>
  );
}

function SlippageIndicator({ original, current }: { original: string; current: string }) {
  const origDate = new Date(original);
  const currDate = new Date(current);
  const diffDays = Math.round((currDate.getTime() - origDate.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return null;
  const slipped = diffDays > 0;
  return (
    <div className={`mt-1 text-xs ${slipped ? 'text-red-600' : 'text-green-600'}`}>
      {slipped ? `Slipped ${diffDays}d` : `Moved up ${Math.abs(diffDays)}d`}
      <span className="text-slate-400"> (orig: {formatDate(original)})</span>
    </div>
  );
}

function SubtaskSection({ task, projectKey, projectUuid }: { task: Task; projectKey: string; projectUuid?: string }) {
  const { data: subtasks } = useSubtasks(task.uuid);
  const createTask = useCreateTask();
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState('');

  async function handleAddSubtask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !projectUuid) return;
    await createTask.mutateAsync({
      projectUuid,
      title: newTitle.trim(),
      parentTaskUuid: task.uuid,
    });
    setNewTitle('');
    setShowAdd(false);
  }

  const doneCount = (subtasks ?? []).filter((s) => s.overallStatus === 'DONE').length;
  const totalCount = (subtasks ?? []).length;

  return (
    <DetailSection
      icon="Layers"
      title="Subtasks"
      count={totalCount}
      action={
        <div className="flex items-center gap-2">
          {totalCount > 0 && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {doneCount}/{totalCount} done
            </span>
          )}
          <Button size="sm" variant="ghost" onClick={() => setShowAdd(!showAdd)}>
            <Icon name="Plus" size={14} /> Add
          </Button>
        </div>
      }
      isEmpty={totalCount === 0 && !showAdd}
      emptyLabel={<>No subtasks yet — click <strong className="font-medium text-slate-500 dark:text-slate-400">Add</strong> to create one</>}
    >
      {/* Progress bar */}
      {totalCount > 0 && (
        <div className="mb-3 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700">
          <div
            className="h-1.5 rounded-full bg-green-500 transition-all"
            style={{ width: `${(doneCount / totalCount) * 100}%` }}
          />
        </div>
      )}

      {/* Add subtask form */}
      {showAdd && (
        <form onSubmit={handleAddSubtask} className="mb-3 flex gap-2">
          <Input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Subtask title…"
            autoFocus
            className="h-8 flex-1 text-xs"
          />
          <Button size="sm" type="submit" disabled={createTask.isPending || !newTitle.trim()}>
            {createTask.isPending ? '…' : 'Add'}
          </Button>
          <Button size="sm" variant="ghost" type="button" onClick={() => { setShowAdd(false); setNewTitle(''); }}>
            Cancel
          </Button>
        </form>
      )}

      {/* Subtask list */}
      {totalCount > 0 && (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {(subtasks ?? []).map((sub) => (
            <li
              key={sub.uuid}
              className="flex items-center gap-3 py-2"
            >
              {sub.overallStatus === 'DONE' ? (
                <Icon name="CheckCircle2" size={16} className="shrink-0 text-green-500" />
              ) : (
                <Icon name="Circle" size={16} className="shrink-0 text-slate-300 dark:text-slate-600" />
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {formatTaskNumber(projectKey, sub.taskNumber)}
                  </span>
                  <span className={`truncate text-sm ${sub.overallStatus === 'DONE' ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-900 dark:text-slate-100'}`}>
                    {sub.title}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge tone={priorityColor(sub.priority)} className="text-xs">
                  {humanizeStatus(sub.priority)}
                </Badge>
                <Badge tone={statusColor(sub.overallStatus)} className="text-xs">
                  {humanizeStatus(sub.overallStatus)}
                </Badge>
                {sub.assignee && (
                  <Avatar
                    name={`${sub.assignee.firstName} ${sub.assignee.lastName}`}
                    size="sm"
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </DetailSection>
  );
}

function WatchersSection({ taskUuid, users, assignees }: { taskUuid: string; users: User[]; assignees: User[] }) {
  const { data: watchers } = useWatchers(taskUuid);
  const addWatcher = useAddWatcher();
  const removeWatcher = useRemoveWatcher();

  const watcherList = watchers ?? [];
  const assigneeUuids = new Set(assignees.map((a) => a.uuid));
  const watcherUuids = new Set(watcherList.map((w) => w.uuid));

  // Filter out users who are already watchers or assignees
  const availableUsers = users.filter(
    (u) => !watcherUuids.has(u.uuid) && !assigneeUuids.has(u.uuid),
  );

  return (
    <DetailSection icon="Eye" title="Watchers" count={watcherList.length}>
      <div className="flex flex-wrap items-center gap-2">
        {watcherList.map((u) => (
          <span
            key={u.uuid}
            className="group inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1 pr-2.5 text-xs dark:border-slate-600 dark:bg-slate-700"
          >
            <Avatar name={`${u.firstName} ${u.lastName}`} size="sm" />
            <span className="text-slate-700 dark:text-slate-300">
              {u.firstName} {u.lastName}
            </span>
            <button
              onClick={() => removeWatcher.mutate({ taskUuid, userUuid: u.uuid })}
              className="ml-0.5 rounded-full p-0.5 text-slate-400 opacity-0 transition-opacity hover:bg-slate-200 hover:text-red-500 group-hover:opacity-100 focus:opacity-100 dark:hover:bg-slate-600 dark:hover:text-red-400"
              aria-label={`Remove watcher ${u.firstName}`}
            >
              <Icon name="X" size={12} />
            </button>
          </span>
        ))}
        <Select
          value=""
          onChange={(e) => {
            if (!e.target.value) return;
            addWatcher.mutate({ taskUuid, userUuid: e.target.value });
            e.target.value = '';
          }}
          className="h-7 w-32 text-xs"
          aria-label="Add watcher"
        >
          <option value="">+ Watch...</option>
          {availableUsers.map((u) => (
            <option key={u.uuid} value={u.uuid}>
              {u.firstName} {u.lastName}
            </option>
          ))}
        </Select>
      </div>
    </DetailSection>
  );
}

function LifecycleStepAssigneePicker({
  step,
  onPick,
  disabled,
}: {
  step: TaskLifecycleStep;
  onPick: (userUuid: string) => void;
  disabled?: boolean;
}) {
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const containerRef = useClickOutside<HTMLDivElement>(close, open);

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
        type="button"
        aria-label="Set step assignee"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className="shrink-0 rounded-full hover:ring-2 hover:ring-brand-300 disabled:opacity-50"
      >
        {step.assignee ? (
          <Avatar
            name={`${step.assignee.firstName} ${step.assignee.lastName}`}
            src={step.assignee.avatarUrl}
            size="sm"
          />
        ) : (
          <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-slate-400 text-xs text-slate-500 dark:border-slate-500 dark:text-slate-400">
            +
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-1 w-48 rounded-md border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-800">
          <ul className="max-h-60 overflow-auto">
            {users.map((u) => (
              <li key={u.uuid}>
                <button
                  type="button"
                  onClick={() => { onPick(u.uuid); setOpen(false); }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1 text-sm hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  <Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatarUrl} size="sm" />
                  <span className="truncate">{u.firstName} {u.lastName}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function LayoutToggle({
  layout,
  onChange,
}: {
  layout: 'stacked' | 'split';
  onChange: (next: 'stacked' | 'split') => void;
}) {
  const next = layout === 'split' ? 'stacked' : 'split';
  const label = layout === 'split' ? 'Stack lifecycle below' : 'Show lifecycle on the right';
  return (
    <button
      type="button"
      data-cy="task-layout-toggle"
      aria-label={label}
      title={label}
      onClick={() => onChange(next)}
      className="shrink-0 rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
    >
      {layout === 'split' ? <Icon name="Rows" size={14} /> : <Icon name="PanelRight" size={14} />}
    </button>
  );
}

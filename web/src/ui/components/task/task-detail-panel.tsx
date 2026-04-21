import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Activity, ArrowRight, Calendar, CheckCircle2, Circle, Clock, ExternalLink, Eye, GitPullRequest, Hourglass, Layers, MessageSquare, Play, Plus, Repeat, Square, Trash2, X } from 'lucide-react';
import { LifecycleStepKey, LifecycleStepStatus, LIFECYCLE_STEP_ORDER, PENDING_STEPS, PhaseType, Task, TaskLifecycleStep, TaskPriority, TaskRecurrence, User, formatRecurrence, parseRecurrence } from '@/core/types/domain';
import { UpdateTaskBody } from '@/core/api/endpoints/tasks.api';
import { Badge } from '../shared/badge';
import {
  displayStatus,
  formatDate,
  formatDuration,
  formatTaskNumber,
  humanizeStatus,
  lifecycleStepColor,
  priorityColor,
  statusColor,
} from '@/core/utils/formatters';
import { useLifecycleSteps, useLifecycleTransition, useUpdateLifecycleStep } from '@/core/hooks/use-lifecycle';
import { useAddWatcher, useCreateTask, useRemoveWatcher, useSubtasks, useTask, useUpdateTask, useWatchers } from '@/core/hooks/use-tasks';
import { usePullRequests, useAddPullRequest, useRemovePullRequest } from '@/core/hooks/use-pull-requests';
import { useUsers } from '@/core/hooks/use-users';
import { useRunningTimer, useStartTimer, useStopTimer } from '@/core/hooks/use-timer';
import { useFeatureFlags } from '@/core/hooks/use-feature-flags';
import { Dialog } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Select, Input, Textarea } from '@/ui/primitives/input';
import { Avatar } from '../shared/avatar';
import { AttachmentsSection } from './attachments-section';
import { ChecklistSection } from './checklist-section';
import { ReviewRoundsSection } from './review-rounds-section';
import { RelationshipsSection } from './relationships-section';
import { DependenciesSection } from './dependencies-section';
import { CommentsSection } from './comments-section';
import { ActivitySection } from './activity-section';
import { Markdown } from '../shared/markdown';
import { PhaseSection } from './phase-section';
import { BounceFromDemoDialog } from './bounce-from-demo-dialog';

interface Props {
  task: Task | null;
  projectKey: string;
  projectUuid?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TaskDetailPanel({ task: taskProp, projectKey, projectUuid, open, onOpenChange }: Props) {
  const flags = useFeatureFlags();
  // Subscribe to the live single-task cache so mutations reflect in the panel
  // without a hard refresh. The parent passes in a snapshot (taskProp) from
  // its list query — we use that as the initial paint and prefer the live
  // query value once it lands.
  const { data: liveTask } = useTask(taskProp?.uuid);
  const task: Task | null = liveTask ?? taskProp;
  const { data: lifecycle } = useLifecycleSteps(task?.uuid);
  const isEpic = task?.type === 'EPIC';
  const { data: subtasks } = useSubtasks(isEpic ? task?.uuid : undefined);
  const updateTask = useUpdateTask();
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];
  const firstUser = users[0];

  const { data: runningTimer } = useRunningTimer(firstUser?.uuid);
  const startTimer = useStartTimer();
  const stopTimer = useStopTimer();
  const isTimerForThisTask = runningTimer && task && runningTimer.taskId === task.id;

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState('');
  const [activeTab, setActiveTab] = useState<'comments' | 'activity'>('comments');
  const [timerTarget, setTimerTarget] = useState<string>('');
  const [showBounceDialog, setShowBounceDialog] = useState(false);

  const originalDescription = task?.description ?? '';
  const hasUnsavedDescription = editingDesc && descDraft !== originalDescription;
  const location = useLocation();
  const pathRef = useRef(location.pathname);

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
    if (hasUnsavedDescription) {
      const leave = window.confirm('You have unsaved changes to the description. Leave anyway?');
      if (!leave) {
        window.history.pushState(null, '', pathRef.current);
        return;
      }
      setEditingDesc(false);
    }
    pathRef.current = location.pathname;
  }, [location.pathname, hasUnsavedDescription]);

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
  const activeStep = allSteps.find((s) => s.status === 'ACTIVE');
  const doneSteps = allSteps.filter((s) => s.status === 'DONE').length;
  const totalSteps = allSteps.length;
  const progressPct = totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={formatTaskNumber(projectKey, task.taskNumber)} size="xl">
      <div className="space-y-4">

        {/* ── Status strip ── */}
        {!isEpic && lifecycle && activeStep && (
          <div className="flex items-center gap-3 rounded-lg bg-brand-50 px-4 py-2.5 dark:bg-brand-900/20">
            <Badge tone={displayStatus(task).color}>{displayStatus(task).label}</Badge>
            <div className="flex-1">
              <div className="h-1.5 rounded-full bg-brand-100 dark:bg-brand-900/40">
                <div className="h-1.5 rounded-full bg-brand-500 transition-all" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
            <span className="shrink-0 text-xs font-medium text-brand-600 dark:text-brand-400">
              {humanizeStatus(lifecycle.currentPhase)}
              {lifecycle.currentDevAttempt > 1 && lifecycle.currentPhase === PhaseType.Development
                ? ` · Attempt ${lifecycle.currentDevAttempt}`
                : ''}
              {' · '}{progressPct}%
            </span>
          </div>
        )}

        {/* ── Title ── */}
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
              className="text-lg font-semibold"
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
          </div>
        ) : (
          <h3
            data-cy="task-title"
            className="cursor-pointer text-lg font-semibold text-slate-900 hover:text-brand dark:text-white dark:hover:text-brand-400"
            onClick={() => { setTitleDraft(task.title); setEditingTitle(true); }}
          >
            {task.title}
          </h3>
        )}

        {/* ── Properties (2-column grid like ClickUp) ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
          {/* Priority */}
          <div className="flex items-center gap-3">
            <span className="w-20 shrink-0 text-xs text-slate-500 dark:text-slate-400">Priority</span>
            <Select
              value={task.priority}
              onChange={(e) => updateTask.mutate({ uuid: task.uuid, patch: { priority: e.target.value as TaskPriority } })}
              className="h-7 min-w-0 flex-1 text-xs"
            >
              <option value="NONE">None</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </Select>
          </div>

          {/* Assignees */}
          <div className="flex items-center gap-3">
            <span className="w-20 shrink-0 text-xs text-slate-500 dark:text-slate-400">Assignees</span>
            <div className="flex items-center min-w-0">
              <div className="flex items-center -space-x-1.5">
                {(task.assignees ?? (task.assignee ? [task.assignee] : [])).map((u) => (
                  <div key={u.uuid} className="group relative">
                    <Avatar name={`${u.firstName} ${u.lastName}`} size="sm" className="ring-2 ring-white dark:ring-slate-800 cursor-pointer" />
                    <button
                      onClick={() => { const ids = (task.assignees ?? []).map((a) => a.uuid); updateTask.mutate({ uuid: task.uuid, patch: { assigneeUuids: ids.filter((id) => id !== u.uuid) } }); }}
                      className="absolute -right-0.5 -top-0.5 hidden rounded-full bg-red-500 p-0.5 text-white group-hover:flex"
                      aria-label={`Remove ${u.firstName}`}
                    >
                      <X size={8} />
                    </button>
                  </div>
                ))}
              </div>
              <Select value="" onChange={(e) => { if (!e.target.value) return; const ids = (task.assignees ?? []).map((a) => a.uuid); if (!ids.includes(e.target.value)) updateTask.mutate({ uuid: task.uuid, patch: { assigneeUuids: [...ids, e.target.value] } }); e.target.value = ''; }} className="ml-1.5 h-6 w-6 shrink-0 cursor-pointer rounded-full border border-dashed border-slate-300 bg-transparent p-0 text-center text-slate-400 hover:border-brand-500 hover:text-brand-500 dark:border-slate-600 dark:hover:border-brand-400 dark:hover:text-brand-400 [&>option]:text-left [&>option]:text-slate-900" aria-label="Add assignee" title="Add assignee">
                <option value="">+</option>
                {users.filter((u) => !(task.assignees ?? []).some((a) => a.uuid === u.uuid)).map((u) => (
                  <option key={u.uuid} value={u.uuid}>{u.firstName} {u.lastName}</option>
                ))}
              </Select>
            </div>
          </div>

          {/* Start date */}
          <div className="flex items-center gap-3">
            <span className="w-20 shrink-0 text-xs text-slate-500 dark:text-slate-400">Start date</span>
            <Input type="date" value={task.startDate ? new Date(task.startDate).toISOString().slice(0, 10) : ''} onChange={(e) => updateTask.mutate({ uuid: task.uuid, patch: { startDate: e.target.value || null } })} className="h-7 min-w-0 flex-1 text-xs" />
          </div>

          {/* Due date */}
          <div className="flex items-center gap-3">
            <span className="w-20 shrink-0 text-xs text-slate-500 dark:text-slate-400">Due date</span>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Input type="date" value={task.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : ''} onChange={(e) => updateTask.mutate({ uuid: task.uuid, patch: { dueDate: e.target.value || null } })} className="h-7 min-w-0 flex-1 text-xs" />
              {task.originalDueDate && task.dueDate && task.originalDueDate !== task.dueDate && (
                <SlippageIndicator original={task.originalDueDate} current={task.dueDate} />
              )}
            </div>
          </div>

          {/* Repeat */}
          <div className="flex items-center gap-3">
            <span className="w-20 shrink-0 text-xs text-slate-500 dark:text-slate-400">Repeat</span>
            <RecurrenceSelect
              value={parseRecurrence(task.recurrence)}
              onChange={(next) =>
                updateTask.mutate({
                  uuid: task.uuid,
                  patch: { recurrence: next },
                })
              }
            />
          </div>

          {/* Estimate */}
          <div className="flex items-center gap-3">
            <span className="w-20 shrink-0 text-xs text-slate-500 dark:text-slate-400">Estimate</span>
            <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <Hourglass size={12} className="text-slate-400" />
              {formatDuration(task.estimatedTotalMinutes)}
              <span className="text-slate-400">(lifecycle)</span>
            </div>
          </div>

          {/* Timer */}
          {!isEpic && (
            <div className="flex items-center gap-3">
              <span className="w-20 shrink-0 text-xs text-slate-500 dark:text-slate-400">Timer</span>
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                {isTimerForThisTask ? (
                  <>
                    <Clock size={12} className="text-blue-500" />
                    <span className="text-xs text-blue-600 whitespace-nowrap">Since {new Date(runningTimer!.startTime).toLocaleTimeString()}</span>
                    <Button size="sm" variant="danger" onClick={() => stopTimer.mutate(runningTimer!.uuid)} disabled={stopTimer.isPending} className="shrink-0 whitespace-nowrap text-xs"><Square size={10} /> Stop</Button>
                  </>
                ) : (
                  <>
                    <Select value={timerTarget} onChange={(e) => setTimerTarget(e.target.value)} className="h-7 min-w-0 flex-1 text-xs" aria-label="Log time to">
                      <option value="">Log time to...</option>
                      {LIFECYCLE_STEP_ORDER.filter((s) => !PENDING_STEPS.includes(s) && s !== LifecycleStepKey.Done).map((k) => (
                        <option key={k} value={`step:${k}`}>{humanizeStatus(k)}</option>
                      ))}
                      <option value="category:SUPPORT">Support</option>
                      <option value="category:DOCUMENTATION">Documentation</option>
                    </Select>
                    <Button size="sm" variant="secondary" onClick={() => { if (firstUser && task) { const isStep = timerTarget.startsWith('step:'); const isCat = timerTarget.startsWith('category:'); startTimer.mutate({ taskUuid: task.uuid, userUuid: firstUser.uuid, ...(isStep ? { lifecycleStepKey: timerTarget.split(':')[1] } : {}), ...(isCat ? { category: timerTarget.split(':')[1] } : {}) }); } }} disabled={startTimer.isPending || !firstUser || !timerTarget} className="shrink-0 whitespace-nowrap text-xs"><Play size={10} /></Button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ── Description ── */}
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Description</div>
          {editingDesc ? (
            <div className="mt-1">
              <Textarea data-cy="task-description-input" value={descDraft} onChange={(e) => setDescDraft(e.target.value)} autoFocus />
              <div className="mt-1 flex gap-2">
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

        {/* ── Lifecycle ── */}
        {!isEpic && lifecycle && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Lifecycle
              </span>
              <span className="text-xs text-slate-400">{doneSteps}/{totalSteps} steps</span>
            </div>
            <div className="space-y-2">
              {lifecycle.phases.map((phase) => (
                <PhaseSection
                  key={phase.phaseType}
                  phase={phase}
                  taskUuid={task.uuid}
                  isCurrentPhase={phase.phaseType === lifecycle.currentPhase}
                  renderStep={(step) => (
                    <LifecycleStepRow
                      step={step}
                      taskUuid={task.uuid}
                      isPendingStep={(PENDING_STEPS as string[]).includes(step.stepKey)}
                    />
                  )}
                  onBounceClick={
                    phase.phaseType === PhaseType.Demo
                      ? () => setShowBounceDialog(true)
                      : undefined
                  }
                />
              ))}
            </div>
          </div>
        )}

        {isEpic && task && <SubtaskSection task={task} projectKey={projectKey} projectUuid={projectUuid} />}

        {/* ── Details accordion ── */}
        <div className="space-y-1">
          <PullRequestsSection taskUuid={task.uuid} />
          <RelationshipsSection taskUuid={task.uuid} projectUuid={projectUuid} projectKey={projectKey} />
          <DependenciesSection taskUuid={task.uuid} projectUuid={projectUuid} projectKey={projectKey} />
          {flags.watchersEnabled && <WatchersSection taskUuid={task.uuid} users={users} assignees={task.assignees ?? (task.assignee ? [task.assignee] : [])} />}
          {flags.checklistsEnabled && <ChecklistSection taskUuid={task.uuid} />}
          {flags.attachmentsEnabled && <AttachmentsSection taskUuid={task.uuid} />}
          {!isEpic && flags.reviewRoundsEnabled && <ReviewRoundsSection taskUuid={task.uuid} />}
        </div>

        {/* ── Comments / Activity ── */}
        <div>
          <div className="flex border-b border-slate-200 dark:border-slate-700">
            {([
              { key: 'comments' as const, label: 'Comments', icon: <MessageSquare size={14} /> },
              { key: 'activity' as const, label: 'Activity', icon: <Activity size={14} /> },
            ]).map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
                  activeTab === tab.key
                    ? 'border-brand-500 text-brand-600 dark:border-brand-400 dark:text-brand-400'
                    : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-300'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>
          <div className="pt-3">
            {activeTab === 'comments' && <CommentsSection taskUuid={task.uuid} />}
            {activeTab === 'activity' && <ActivitySection taskId={task.id} />}
          </div>
        </div>
      </div>
      {task && (
        <BounceFromDemoDialog
          taskUuid={task.uuid}
          open={showBounceDialog}
          onOpenChange={setShowBounceDialog}
        />
      )}
    </Dialog>
  );
}

function LifecycleStepRow({ step, taskUuid, isPendingStep }: {
  step: TaskLifecycleStep;
  taskUuid: string;
  isPendingStep: boolean;
}) {
  const transition = useLifecycleTransition();
  const updateStep = useUpdateLifecycleStep();
  const [editingEstimate, setEditingEstimate] = useState(false);
  const [estimateDraft, setEstimateDraft] = useState('');

  const isActive = step.status === LifecycleStepStatus.Active;
  const isDone = step.status === LifecycleStepStatus.Done;
  const isSkipped = step.status === LifecycleStepStatus.Skipped;

  function saveEstimate() {
    const mins = parseInt(estimateDraft, 10);
    if (!isNaN(mins) && mins >= 0) {
      updateStep.mutate({ stepUuid: step.uuid, estimatedMinutes: mins });
    }
    setEditingEstimate(false);
  }

  return (
    <div
      className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors ${
        isActive
          ? 'bg-brand-50 border border-brand-200 dark:bg-brand-900/20 dark:border-brand-800'
          : 'hover:bg-slate-50 dark:hover:bg-slate-800'
      } ${isSkipped ? 'opacity-40' : ''}`}
    >
      <div className="w-5 shrink-0 text-center">
        {isDone && <CheckCircle2 size={16} className="text-green-500" />}
        {isActive && <Circle size={16} className="text-brand-500 fill-brand-500" />}
        {isSkipped && <X size={16} className="text-slate-400" />}
        {step.status === LifecycleStepStatus.Todo && <Circle size={16} className="text-slate-300 dark:text-slate-600" />}
      </div>

      <div className="flex-1 min-w-0">
        <span className={`${isPendingStep ? 'text-slate-500 dark:text-slate-400 italic' : 'text-slate-900 dark:text-white'} ${isActive ? 'font-semibold' : ''}`}>
          {humanizeStatus(step.stepKey)}
        </span>
      </div>

      {!isPendingStep && step.stepKey !== LifecycleStepKey.Done && (
        editingEstimate ? (
          <Input
            data-cy="lifecycle-step-estimate-input"
            type="number"
            min={0}
            autoFocus
            value={estimateDraft}
            onChange={(e) => setEstimateDraft(e.target.value)}
            onBlur={saveEstimate}
            onKeyDown={(e) => { if (e.key === 'Enter') saveEstimate(); if (e.key === 'Escape') setEditingEstimate(false); }}
            className="h-7 w-16 shrink-0 px-1.5 py-0.5 text-xs"
            placeholder="min"
          />
        ) : (
          <button
            data-cy="lifecycle-step-estimate-button"
            onClick={() => { setEstimateDraft(String(step.estimatedMinutes ?? '')); setEditingEstimate(true); }}
            className="shrink-0 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
            title="Click to set estimate (minutes)"
          >
            <Hourglass size={10} className="mr-0.5 inline" />
            {step.estimatedMinutes ? formatDuration(step.estimatedMinutes) : 'Est.'}
          </button>
        )
      )}

      {step.timeSpentMinutes > 0 && (
        <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400" title="Time spent">
          <Clock size={10} className="mr-0.5 inline" />{formatDuration(step.timeSpentMinutes)}
        </span>
      )}

      {step.assignee && !isPendingStep && (
        <Avatar name={`${step.assignee.firstName} ${step.assignee.lastName}`} src={step.assignee.avatarUrl} size="sm" />
      )}

      {!isActive && step.stepKey !== LifecycleStepKey.Done && (
        <button
          onClick={() => transition.mutate({ taskUuid, toStep: step.stepKey })}
          disabled={transition.isPending}
          className="shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-xs text-brand-600 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-900/30"
        >
          {isDone || isSkipped ? 'Reopen' : 'Go here'}
        </button>
      )}

      {isActive && step.stepKey !== LifecycleStepKey.Done && (
        <Badge tone="bg-brand-100 text-brand-700">Current</Badge>
      )}

      {step.stepKey === LifecycleStepKey.Done && !isDone && (
        <Button
          size="sm"
          variant="primary"
          onClick={() => transition.mutate({ taskUuid, toStep: LifecycleStepKey.Done })}
          disabled={transition.isPending}
          className="shrink-0 whitespace-nowrap text-xs"
        >
          Mark Done
        </Button>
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
      case 'MERGED': return <CheckCircle2 size={14} className="text-purple-500" />;
      case 'CLOSED': return <X size={14} className="text-red-500" />;
      default: return <GitPullRequest size={14} className="text-green-500" />;
    }
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
          <GitPullRequest size={12} />
          Pull Requests
          {prList.length > 0 && (
            <span className="ml-1 font-normal">({prList.length})</span>
          )}
        </div>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700"
        >
          <Plus size={14} />
        </button>
      </div>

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
                <Trash2 size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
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
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
          <Layers size={16} />
          Subtasks
          {totalCount > 0 && (
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              {doneCount}/{totalCount} done
            </span>
          )}
        </div>
        <Button size="sm" variant="ghost" onClick={() => setShowAdd(!showAdd)}>
          <Plus size={14} /> Add
        </Button>
      </div>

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
      <div className="space-y-1">
        {(subtasks ?? []).map((sub) => (
          <div
            key={sub.uuid}
            className="flex items-center gap-3 rounded-md border border-slate-100 px-3 py-2 dark:border-slate-700"
          >
            {sub.overallStatus === 'DONE' ? (
              <CheckCircle2 size={16} className="shrink-0 text-green-500" />
            ) : (
              <Circle size={16} className="shrink-0 text-slate-300 dark:text-slate-600" />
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
              <Badge tone={priorityColor(sub.priority)} className="text-[10px]">
                {humanizeStatus(sub.priority)}
              </Badge>
              <Badge tone={statusColor(sub.overallStatus)} className="text-[10px]">
                {humanizeStatus(sub.overallStatus)}
              </Badge>
              {sub.assignee && (
                <Avatar
                  name={`${sub.assignee.firstName} ${sub.assignee.lastName}`}
                  size="sm"
                />
              )}
            </div>
          </div>
        ))}
        {(subtasks ?? []).length === 0 && !showAdd && (
          <div className="rounded-md border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-600 dark:text-slate-500">
            No subtasks yet — click <strong>Add</strong> to create one
          </div>
        )}
      </div>
    </div>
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
    <div>
      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
        <Eye size={12} />
        Watchers
        {watcherList.length > 0 && (
          <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-slate-600 dark:bg-slate-600 dark:text-slate-300">
            {watcherList.length}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {watcherList.map((u) => (
          <span
            key={u.uuid}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1 pr-2.5 text-xs dark:border-slate-600 dark:bg-slate-700"
          >
            <Avatar name={`${u.firstName} ${u.lastName}`} size="sm" />
            <span className="text-slate-700 dark:text-slate-300">
              {u.firstName} {u.lastName}
            </span>
            <button
              onClick={() => removeWatcher.mutate({ taskUuid, userUuid: u.uuid })}
              className="ml-0.5 rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-red-500 dark:hover:bg-slate-600 dark:hover:text-red-400"
              aria-label={`Remove watcher ${u.firstName}`}
            >
              <X size={12} />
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
    </div>
  );
}

// -----------------------------------------------------------------------
// Recurrence selector
// -----------------------------------------------------------------------

function RecurrenceSelect({
  value,
  onChange,
}: {
  value: TaskRecurrence | null;
  onChange: (next: TaskRecurrence | null) => void;
}) {
  const current = value ? `${value.freq}:${value.interval}` : '';
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <Repeat
        size={12}
        className={value ? 'text-brand-500' : 'text-slate-400'}
        aria-hidden="true"
      />
      <Select
        value={current}
        onChange={(e) => {
          const v = e.target.value;
          if (!v) onChange(null);
          else {
            const [freq, interval] = v.split(':');
            onChange({
              freq: freq as 'DAILY' | 'WEEKLY' | 'MONTHLY',
              interval: parseInt(interval, 10),
            });
          }
        }}
        className="h-7 min-w-0 flex-1 text-xs"
        aria-label="Task recurrence"
      >
        <option value="">Does not repeat</option>
        <option value="DAILY:1">Daily</option>
        <option value="WEEKLY:1">Weekly</option>
        <option value="WEEKLY:2">Every 2 weeks</option>
        <option value="MONTHLY:1">Monthly</option>
      </Select>
      {value && (
        <span className="shrink-0 text-[10px] text-slate-400">{formatRecurrence(value)}</span>
      )}
    </div>
  );
}

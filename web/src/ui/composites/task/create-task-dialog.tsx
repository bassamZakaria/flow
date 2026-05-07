import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import {
  Dialog,
  DialogFieldLabel,
  Button,
  Input,
  Select,
  Textarea,
  Skeleton,
  EmptyState,
  Avatar,
  Badge,
  Menu,
  MenuItem,
} from '@/ui/primitives';
import { Icon } from '@/ui/atoms/icon';
import { displayUserName, displayUserInitials } from '@/core/utils/display';
import { useCreateTask } from '@/core/hooks/use-tasks';
import { useSpaces } from '@/core/hooks/use-spaces';
import { useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useAuth } from '@/core/hooks/use-auth';
import {
  useProjectWorkflowAssignment,
  useWorkflowVersionTree,
} from '@/core/hooks/use-project-workflow';
import { TaskPriority, User } from '@/core/types/domain';
import { WorkflowStepBehavior } from '@/core/types/workflow';
import type { WorkflowPhase, WorkflowStep } from '@/core/types/workflow';
import { PriorityChip } from '@/ui/composites/shared/form-fields';

interface Props {
  projectUuid?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pre-fill the task title (e.g. when creating a task from a PR). */
  initialTitle?: string;
  /** Pre-fill the description (e.g. PR body or URL). */
  initialDescription?: string;
  /** Fired with the newly-created task. Lets callers chain follow-up
   *  actions like attaching a PR URL after creation. */
  onCreated?: (task: { uuid: string; title: string }) => void | Promise<void>;
}

type StepFormEntry = { assigneeUuid?: string; estimatedHours?: number };

export function CreateTaskDialog({
  projectUuid: initialProjectUuid,
  open,
  onOpenChange,
  initialTitle,
  initialDescription,
  onCreated,
}: Props) {
  const [title, setTitle] = useState(initialTitle ?? '');
  const [description, setDescription] = useState(initialDescription ?? '');
  const [type, setType] = useState('TASK');
  const [priority, setPriority] = useState<TaskPriority>(TaskPriority.None);
  const [spaceUuid, setSpaceUuid] = useState('');
  const [projectUuid, setProjectUuid] = useState(initialProjectUuid ?? '');
  const [stepEntries, setStepEntries] = useState<Record<string, StepFormEntry>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const createTask = useCreateTask();
  const { workspace } = useCurrentWorkspace();
  const workspaceUuid = workspace?.uuid;
  const { data: spacesData } = useSpaces(workspaceUuid);
  const spaces = spacesData?.items ?? [];
  const { data: projectsData } = useProjectsForWorkspace(workspaceUuid);
  const allProjects = projectsData?.items ?? [];

  const assignmentQuery = useProjectWorkflowAssignment(projectUuid, !!projectUuid);
  const versionUuid = assignmentQuery.data?.workflowVersion?.uuid;
  const treeQuery = useWorkflowVersionTree(versionUuid, !!versionUuid);
  const { data: members } = useWorkspaceMembers(workspaceUuid);
  const workspaceUsers = (members ?? []).map((m) => m.user);
  const { user: currentUser } = useAuth();

  const spaceIdByUuid = useMemo(() => {
    const m = new Map<string, number>();
    spaces.forEach((s) => m.set(s.uuid, s.id));
    return m;
  }, [spaces]);

  useEffect(() => {
    if (!initialProjectUuid || allProjects.length === 0) return;
    const p = allProjects.find((x) => x.uuid === initialProjectUuid);
    if (!p) return;
    setProjectUuid(p.uuid);
    const space = spaces.find((s) => s.id === p.spaceId);
    if (space) setSpaceUuid(space.uuid);
  }, [initialProjectUuid, allProjects, spaces]);

  useEffect(() => {
    setStepEntries((prev) => {
      const validUuids = new Set((treeQuery.data?.steps ?? []).map((s) => s.uuid));
      if (validUuids.size === 0) return prev;
      const next: Record<string, StepFormEntry> = {};
      for (const [k, v] of Object.entries(prev)) if (validUuids.has(k)) next[k] = v;
      return next;
    });
  }, [treeQuery.data]);

  useEffect(() => {
    setSubmitAttempted(false);
  }, [open, projectUuid]);

  const projectsForSpace = useMemo(() => {
    if (!spaceUuid) return [];
    const sid = spaceIdByUuid.get(spaceUuid);
    if (sid == null) return [];
    return allProjects.filter((p) => p.spaceId === sid);
  }, [allProjects, spaceUuid, spaceIdByUuid]);

  const planSteps = useMemo(
    () => (treeQuery.data?.steps ?? []).filter((s) => s.behaviorKind !== WorkflowStepBehavior.Terminal),
    [treeQuery.data],
  );

  const stepCompleteness = useMemo(() => {
    const map = new Map<string, { hasAssignee: boolean; hasEstimate: boolean }>();
    for (const s of planSteps) {
      const e = stepEntries[s.uuid];
      map.set(s.uuid, {
        hasAssignee: !!e?.assigneeUuid,
        hasEstimate: typeof e?.estimatedHours === 'number' && (e.estimatedHours ?? 0) > 0,
      });
    }
    return map;
  }, [planSteps, stepEntries]);

  const totalHours = useMemo(
    () =>
      planSteps.reduce((sum, s) => {
        const e = stepEntries[s.uuid];
        return sum + (typeof e?.estimatedHours === 'number' ? e.estimatedHours : 0);
      }, 0),
    [planSteps, stepEntries],
  );

  const incompleteCount = useMemo(
    () =>
      planSteps.filter((s) => {
        const c = stepCompleteness.get(s.uuid);
        return !c?.hasAssignee || !c?.hasEstimate;
      }).length,
    [planSteps, stepCompleteness],
  );

  const workflowFetchInFlight =
    !!projectUuid && (assignmentQuery.isLoading || treeQuery.isLoading);
  const workflowAbsent = !!projectUuid && !workflowFetchInFlight && !versionUuid;
  const workflowErrored = !!treeQuery.error;
  const planRequired =
    !!projectUuid && !workflowAbsent && !workflowErrored && !workflowFetchInFlight;
  const planComplete =
    workflowAbsent ||
    workflowErrored ||
    (planRequired && planSteps.length > 0 && incompleteCount === 0);

  // Re-seed form values when the dialog re-opens with fresh prefill props
  // (e.g. a different PR's title arriving from PullRequestsPage).
  useEffect(() => {
    if (!open) return;
    setTitle(initialTitle ?? '');
    setDescription(initialDescription ?? '');
  }, [open, initialTitle, initialDescription]);

  function resetForm() {
    setTitle(initialTitle ?? '');
    setDescription(initialDescription ?? '');
    setType('TASK');
    setPriority(TaskPriority.None);
    setSpaceUuid('');
    setProjectUuid(initialProjectUuid ?? '');
    setStepEntries({});
    setSubmitAttempted(false);
  }

  function patchEntry(stepUuid: string, patch: StepFormEntry) {
    setStepEntries((prev) => ({ ...prev, [stepUuid]: { ...prev[stepUuid], ...patch } }));
  }

  function assignAllToMe() {
    if (!currentUser) return;
    setStepEntries((prev) => {
      const next = { ...prev };
      for (const s of planSteps) {
        if (!next[s.uuid]?.assigneeUuid) {
          next[s.uuid] = { ...next[s.uuid], assigneeUuid: currentUser.uuid };
        }
      }
      return next;
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !projectUuid) return;
    setSubmitAttempted(true);
    if (!planComplete) return;

    const lifecycleSteps = Object.entries(stepEntries)
      .filter(([, v]) => v.assigneeUuid || typeof v.estimatedHours === 'number')
      .map(([stepUuid, v]) => ({
        stepUuid,
        ...(v.assigneeUuid ? { assigneeUuids: [v.assigneeUuid] } : {}),
        ...(typeof v.estimatedHours === 'number'
          ? { estimatedMinutes: Math.round(v.estimatedHours * 60) }
          : {}),
      }));

    const created = await createTask.mutateAsync({
      projectUuid,
      title: title.trim(),
      description: description.trim() || undefined,
      type,
      priority,
      ...(lifecycleSteps.length ? { lifecycleSteps } : {}),
    });
    if (onCreated) {
      try {
        await onCreated({ uuid: created.uuid, title: created.title });
      } catch {
        // Surfaced via the caller's toast pipeline; nothing to do here.
      }
    }
    resetForm();
    onOpenChange(false);
  }

  const canSubmit =
    !!title.trim() && !!projectUuid && planComplete && !createTask.isPending;

  const submitTitle =
    !planComplete && planRequired
      ? "Complete every step's assignee and estimate"
      : undefined;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title="Create task"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            type="submit"
            form="create-task-form"
            data-cy="create-task-submit"
            disabled={!canSubmit}
            title={submitTitle}
          >
            {createTask.isPending ? 'Creating…' : 'Create task'}
          </Button>
        </>
      }
    >
      <form id="create-task-form" onSubmit={submit} data-cy="create-task-form" className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <DialogFieldLabel>Space</DialogFieldLabel>
            <Select
              data-cy="create-task-space"
              value={spaceUuid}
              onChange={(e) => {
                setSpaceUuid(e.target.value);
                setProjectUuid('');
              }}
            >
              <option value="">Select a space…</option>
              {spaces.map((s) => (
                <option key={s.uuid} value={s.uuid}>{s.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <DialogFieldLabel>Project</DialogFieldLabel>
            <Select
              data-cy="create-task-project"
              value={projectUuid}
              disabled={!spaceUuid}
              onChange={(e) => {
                setProjectUuid(e.target.value);
              }}
            >
              <option value="">{spaceUuid ? 'Select a project…' : 'Pick a space first'}</option>
              {projectsForSpace.map((p) => (
                <option key={p.uuid} value={p.uuid}>{p.name}</option>
              ))}
            </Select>
          </div>
        </div>
        <div>
          <DialogFieldLabel>Title</DialogFieldLabel>
          <Input data-cy="task-title-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What needs to be done?" autoFocus />
        </div>
        <div>
          <DialogFieldLabel>Description</DialogFieldLabel>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <DialogFieldLabel>Type</DialogFieldLabel>
            <Select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="TASK">Task</option>
              <option value="BUG">Bug</option>
              <option value="EPIC">Epic</option>
            </Select>
          </div>
          <div>
            <DialogFieldLabel>Priority</DialogFieldLabel>
            <div className="flex h-9 items-center rounded-md border border-slate-200 px-1 dark:border-slate-700">
              <PriorityChip value={priority} onChange={setPriority} dataCy="create-task-priority" />
            </div>
          </div>
        </div>

        {projectUuid && (
          <LifecyclePlanSection
            treeLoading={workflowFetchInFlight}
            treeError={treeQuery.error as Error | null}
            assignmentMissing={workflowAbsent}
            phases={treeQuery.data?.phases ?? []}
            steps={treeQuery.data?.steps ?? []}
            users={workspaceUsers}
            entries={stepEntries}
            stepCompleteness={stepCompleteness}
            totalHours={totalHours}
            incompleteCount={incompleteCount}
            showValidation={submitAttempted}
            onEntryChange={patchEntry}
            onAssignAllToMe={currentUser ? assignAllToMe : undefined}
          />
        )}

        {createTask.isError && (
          <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
            {(createTask.error as Error).message}
          </div>
        )}
      </form>
    </Dialog>
  );
}

interface LifecyclePlanSectionProps {
  treeLoading: boolean;
  treeError: Error | null;
  assignmentMissing: boolean;
  phases: WorkflowPhase[];
  steps: WorkflowStep[];
  users: User[];
  entries: Record<string, StepFormEntry>;
  stepCompleteness: Map<string, { hasAssignee: boolean; hasEstimate: boolean }>;
  totalHours: number;
  incompleteCount: number;
  showValidation: boolean;
  onEntryChange: (stepUuid: string, patch: StepFormEntry) => void;
  onAssignAllToMe?: () => void;
}

function LifecyclePlanSection({
  treeLoading,
  treeError,
  assignmentMissing,
  phases,
  steps,
  users,
  entries,
  stepCompleteness,
  totalHours,
  incompleteCount,
  showValidation,
  onEntryChange,
  onAssignAllToMe,
}: LifecyclePlanSectionProps) {
  const planSteps = steps.filter((s) => s.behaviorKind !== WorkflowStepBehavior.Terminal);

  const stepsByPhase = useMemo(() => {
    const m = new Map<string, WorkflowStep[]>();
    for (const s of steps) {
      if (!m.has(s.phaseUuid)) m.set(s.phaseUuid, []);
      m.get(s.phaseUuid)!.push(s);
    }
    for (const list of m.values()) list.sort((a, b) => a.position - b.position);
    return m;
  }, [steps]);
  const orderedPhases = useMemo(() => [...phases].sort((a, b) => a.position - b.position), [phases]);

  const totalLabel = `${totalHours.toFixed(1)}h`;

  return (
    <div data-cy="lifecycle-plan-section" className="rounded-md border border-slate-200 dark:border-slate-700">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">
            Lifecycle plan <span className="text-red-600">*</span>
          </p>
          <p className="text-xs text-slate-500">Every step needs an assignee and estimate.</p>
        </div>
        {!treeLoading && !treeError && !assignmentMissing && planSteps.length > 0 && (
          <div className="flex shrink-0 items-center gap-2 text-xs">
            <span
              data-cy="lifecycle-plan-total"
              className="rounded-full bg-slate-100 px-2 py-1 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
            >
              Total {totalLabel} · {planSteps.length} step{planSteps.length === 1 ? '' : 's'}
            </span>
            {incompleteCount > 0 && (
              <span
                data-cy="lifecycle-plan-incomplete"
                className="rounded-full bg-amber-100 px-2 py-1 font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
              >
                {incompleteCount} incomplete
              </span>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-slate-200 px-3 py-3 dark:border-slate-700">
        {treeLoading && <Skeleton className="h-32 w-full" />}
        {treeError && (
          <p className="text-sm text-red-600">
            Couldn't load the workflow for this project. Submit is still allowed.
          </p>
        )}
        {assignmentMissing && (
          <EmptyState
            title="No workflow assigned"
            description="This project has no workflow. Assign one in Project Settings."
          />
        )}
        {!treeLoading && !treeError && !assignmentMissing && (
          <>
            {onAssignAllToMe && planSteps.length > 0 && (
              <div className="mb-3">
                <button
                  type="button"
                  data-cy="lifecycle-plan-assign-me"
                  onClick={onAssignAllToMe}
                  className="text-xs font-medium text-brand-700 hover:underline dark:text-brand-300"
                >
                  Assign all empty steps to me
                </button>
              </div>
            )}
            <div className="space-y-4">
              {orderedPhases.map((phase) => {
                const phaseSteps = stepsByPhase.get(phase.uuid) ?? [];
                if (phaseSteps.length === 0) return null;
                return (
                  <div key={phase.uuid}>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {phase.name}
                    </p>
                    <ul className="space-y-3">
                      {phaseSteps.map((step) => {
                        if (step.behaviorKind === WorkflowStepBehavior.Terminal) {
                          return (
                            <li
                              key={step.uuid}
                              className="flex items-center justify-between gap-2 rounded-md border border-dashed border-slate-200 px-3 py-2 text-sm text-slate-500 dark:border-slate-700"
                            >
                              <span className="min-w-0 truncate">{step.name}</span>
                              <span className="shrink-0 text-xs italic">End state</span>
                            </li>
                          );
                        }
                        const entry = entries[step.uuid] ?? {};
                        const completeness = stepCompleteness.get(step.uuid) ?? {
                          hasAssignee: false,
                          hasEstimate: false,
                        };
                        return (
                          <li
                            key={step.uuid}
                            data-cy="plan-step-row"
                            data-step-uuid={step.uuid}
                            className="space-y-1.5"
                          >
                            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                              {step.name}
                            </p>
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                              <div className="min-w-0 flex-1">
                                <AssigneePicker
                                  value={entry.assigneeUuid}
                                  users={users}
                                  ariaLabel={`Assignee for ${step.name}`}
                                  invalid={showValidation && !completeness.hasAssignee}
                                  onChange={(uuid) => onEntryChange(step.uuid, { assigneeUuid: uuid })}
                                />
                              </div>
                              <div className="shrink-0">
                                <EstimateStepper
                                  value={entry.estimatedHours}
                                  ariaLabel={`Estimate in hours for ${step.name}`}
                                  invalid={showValidation && !completeness.hasEstimate}
                                  onChange={(n) =>
                                    onEntryChange(step.uuid, { estimatedHours: n })
                                  }
                                />
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface AssigneePickerProps {
  value?: string;
  users: User[];
  ariaLabel: string;
  invalid: boolean;
  onChange: (uuid: string | undefined) => void;
}

function AssigneePicker({ value, users, ariaLabel, invalid, onChange }: AssigneePickerProps) {
  const selected = users.find((u) => u.uuid === value);
  const ringClass = invalid
    ? 'ring-1 ring-red-500 dark:ring-red-400'
    : 'ring-1 ring-transparent';

  const trigger = (
    <button
      type="button"
      data-cy="plan-step-assignee"
      aria-label={ariaLabel}
      className={clsx(
        'flex h-9 w-full items-center gap-2 rounded-md border border-slate-200 bg-white px-2 text-left text-sm transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-600',
        ringClass,
      )}
    >
      {selected ? (
        <>
          <Avatar
            size="sm"
            name={`${selected.firstName} ${selected.lastName}`}
            src={selected.avatarUrl ?? null}
            invited={!!selected.invitedAt}
            initials={displayUserInitials(selected)}
          />
          <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-100">
            {displayUserName(selected)}
          </span>
          {selected.invitedAt && (
            <Badge tone="bg-slate-100 text-slate-500 dark:bg-slate-700/60 dark:text-slate-400" className="shrink-0">
              Invited
            </Badge>
          )}
        </>
      ) : (
        <>
          <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-400 dark:border-slate-600">
            <Icon name="User" size={14} />
          </span>
          <span className="min-w-0 flex-1 truncate text-slate-500">
            {invalid ? 'Required' : 'Assign…'}
          </span>
        </>
      )}
      <Icon name="ChevronDown" size={14} className="shrink-0 text-slate-400" />
    </button>
  );

  return (
    <Menu trigger={trigger} className="max-h-64 w-64 overflow-y-auto">
      {selected && (
        <MenuItem onClick={() => onChange(undefined)}>
          <span className="text-slate-500">Clear assignee</span>
        </MenuItem>
      )}
      {users.map((u) => (
        <MenuItem key={u.uuid} onClick={() => onChange(u.uuid)}>
          <span className="flex min-w-0 items-center gap-2">
            <Avatar
              size="sm"
              name={`${u.firstName} ${u.lastName}`}
              src={u.avatarUrl ?? null}
              invited={!!u.invitedAt}
              initials={displayUserInitials(u)}
            />
            <span className="min-w-0 flex-1 truncate">{displayUserName(u)}</span>
            {u.invitedAt && (
              <Badge tone="bg-slate-100 text-slate-500 dark:bg-slate-700/60 dark:text-slate-400" className="shrink-0">
                Invited
              </Badge>
            )}
          </span>
        </MenuItem>
      ))}
    </Menu>
  );
}

interface EstimateStepperProps {
  value?: number;
  ariaLabel: string;
  invalid: boolean;
  onChange: (value: number | undefined) => void;
}

function EstimateStepper({ value, ariaLabel, invalid, onChange }: EstimateStepperProps) {
  const ringClass = invalid
    ? 'ring-1 ring-red-500 dark:ring-red-400'
    : 'ring-1 ring-transparent';
  const step = 0.5;

  function bump(direction: 1 | -1) {
    const current = typeof value === 'number' ? value : 0;
    const next = Math.max(0, Math.round((current + direction * step) * 2) / 2);
    onChange(next === 0 && direction < 0 ? undefined : next);
  }

  return (
    <div
      className={clsx(
        'flex h-9 w-32 items-center rounded-md border border-slate-200 bg-white text-sm dark:border-slate-700 dark:bg-slate-800',
        ringClass,
      )}
    >
      <button
        type="button"
        aria-label={`Decrease ${ariaLabel}`}
        className="flex h-full w-8 items-center justify-center text-slate-500 hover:text-slate-700 disabled:opacity-40 dark:hover:text-slate-200"
        onClick={() => bump(-1)}
        disabled={!value}
      >
        <Icon name="Minus" size={14} />
      </button>
      <Input
        data-cy="plan-step-estimate"
        aria-label={ariaLabel}
        type="number"
        min={0}
        step={step}
        placeholder="—"
        value={value ?? ''}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === '') {
            onChange(undefined);
            return;
          }
          const n = Number(raw);
          onChange(Number.isFinite(n) && n >= 0 ? n : undefined);
        }}
        className="h-full w-full border-0 bg-transparent px-1 text-center focus-visible:ring-0"
      />
      <span className="px-1 text-xs text-slate-400">h</span>
      <button
        type="button"
        aria-label={`Increase ${ariaLabel}`}
        className="flex h-full w-8 items-center justify-center text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
        onClick={() => bump(1)}
      >
        <Icon name="Plus" size={14} />
      </button>
    </div>
  );
}

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dialog, DialogFieldLabel } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Input, Select, Textarea } from '@/ui/primitives/input';
import { useCreateTask } from '@/core/hooks/use-tasks';
import { useUsers } from '@/core/hooks/use-users';
import { useSpaces } from '@/core/hooks/use-spaces';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import {
  LIFECYCLE_STEP_ORDER,
  LifecycleStepKey,
  PENDING_STEPS,
  PhaseType,
  TaskPriority,
  User,
} from '@/core/types/domain';
import { PriorityChip } from '@/ui/components/shared/form-fields';
import { Avatar } from '@/ui/components/shared/avatar';
import { LIFECYCLE_STEP_LABELS, PHASE_LABELS, PHASE_CHIP_TONE } from './lifecycle-labels';
import { formatDuration, parseDurationToMinutes } from '@/core/utils/formatters';

interface Props {
  projectUuid?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type StepDraft = { assigneeUuid?: string; estimateText: string };

const PENDING_SET = new Set<LifecycleStepKey>(PENDING_STEPS);
const WORKING_STEPS: LifecycleStepKey[] = LIFECYCLE_STEP_ORDER.filter(
  (s) => !PENDING_SET.has(s) && s !== LifecycleStepKey.Deployed,
);

const STEP_TO_PHASE: Record<LifecycleStepKey, PhaseType> = {
  [LifecycleStepKey.Research]: PhaseType.Design,
  [LifecycleStepKey.PendingDesign]: PhaseType.Design,
  [LifecycleStepKey.Design]: PhaseType.Design,
  [LifecycleStepKey.PendingDesignReview]: PhaseType.Design,
  [LifecycleStepKey.DesignReview]: PhaseType.Design,
  [LifecycleStepKey.PendingFixDesignComments]: PhaseType.Design,
  [LifecycleStepKey.FixDesignComments]: PhaseType.Design,
  [LifecycleStepKey.PendingDevelopment]: PhaseType.Development,
  [LifecycleStepKey.Development]: PhaseType.Development,
  [LifecycleStepKey.PendingPrReview]: PhaseType.Development,
  [LifecycleStepKey.PrReview]: PhaseType.Development,
  [LifecycleStepKey.PendingFixReviewComments]: PhaseType.Development,
  [LifecycleStepKey.FixReviewComments]: PhaseType.Development,
  [LifecycleStepKey.PendingDemo]: PhaseType.Demo,
  [LifecycleStepKey.Demo]: PhaseType.Demo,
  [LifecycleStepKey.PendingDeployment]: PhaseType.Done,
  [LifecycleStepKey.Deployed]: PhaseType.Done,
};

const PHASE_ORDER: PhaseType[] = [PhaseType.Design, PhaseType.Development, PhaseType.Demo, PhaseType.Done];

const GROUPED_WORKING_STEPS: Array<{ phase: PhaseType; steps: LifecycleStepKey[] }> = PHASE_ORDER
  .map((phase) => ({ phase, steps: WORKING_STEPS.filter((s) => STEP_TO_PHASE[s] === phase) }))
  .filter((g) => g.steps.length > 0);

export function CreateTaskDialog({ projectUuid: initialProjectUuid, open, onOpenChange }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('TASK');
  const [priority, setPriority] = useState<TaskPriority>(TaskPriority.None);
  const [stepDrafts, setStepDrafts] = useState<Record<string, StepDraft>>({});
  const [spaceUuid, setSpaceUuid] = useState('');
  const [projectUuid, setProjectUuid] = useState(initialProjectUuid ?? '');
  const createTask = useCreateTask();
  const { data: usersData } = useUsers();
  const { workspace } = useCurrentWorkspace();
  const workspaceUuid = workspace?.uuid;
  const { data: spacesData } = useSpaces(workspaceUuid);
  const spaces = spacesData?.items ?? [];
  const { data: projectsData } = useProjectsForWorkspace(workspaceUuid);
  const allProjects = projectsData?.items ?? [];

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

  const projectsForSpace = useMemo(() => {
    if (!spaceUuid) return [];
    const sid = spaceIdByUuid.get(spaceUuid);
    if (sid == null) return [];
    return allProjects.filter((p) => p.spaceId === sid);
  }, [allProjects, spaceUuid, spaceIdByUuid]);

  const users = usersData?.items ?? [];
  const showLifecycle = type === 'TASK' || type === 'BUG';

  function resetForm() {
    setTitle('');
    setDescription('');
    setType('TASK');
    setPriority(TaskPriority.None);
    setStepDrafts({});
    setSpaceUuid('');
    setProjectUuid(initialProjectUuid ?? '');
  }

  function updateStep(key: LifecycleStepKey, patch: Partial<StepDraft>) {
    setStepDrafts((prev) => {
      const existing = prev[key] ?? { estimateText: '' };
      return { ...prev, [key]: { ...existing, ...patch } };
    });
  }

  function applyToAllAssignee(userUuid: string | undefined) {
    setStepDrafts((prev) => {
      const next = { ...prev };
      for (const key of WORKING_STEPS) {
        const existing = next[key] ?? { estimateText: '' };
        next[key] = { ...existing, assigneeUuid: userUuid };
      }
      return next;
    });
  }

  function applyToAllEstimate(text: string) {
    setStepDrafts((prev) => {
      const next = { ...prev };
      for (const key of WORKING_STEPS) {
        const existing = next[key] ?? { estimateText: '' };
        next[key] = { ...existing, estimateText: text };
      }
      return next;
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !projectUuid) return;

    const lifecycleSteps = showLifecycle
      ? WORKING_STEPS.flatMap((stepKey) => {
          const draft = stepDrafts[stepKey];
          if (!draft) return [];
          const trimmed = draft.estimateText.trim();
          const mins = trimmed ? parseDurationToMinutes(trimmed) : null;
          const hasAssignee = !!draft.assigneeUuid;
          const hasEstimate = mins !== null && mins !== undefined;
          if (!hasAssignee && !hasEstimate) return [];
          return [{
            stepKey,
            ...(hasAssignee ? { assigneeUuid: draft.assigneeUuid } : {}),
            ...(hasEstimate ? { estimatedMinutes: mins! } : {}),
          }];
        })
      : undefined;

    await createTask.mutateAsync({
      projectUuid,
      title: title.trim(),
      description: description.trim() || undefined,
      type,
      priority,
      ...(lifecycleSteps && lifecycleSteps.length ? { lifecycleSteps } : {}),
    });
    resetForm();
    onOpenChange(false);
  }

  const canSubmit = !!title.trim() && !!projectUuid && !createTask.isPending;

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

        {showLifecycle && (
          <div className="space-y-2">
            <DialogFieldLabel>Lifecycle steps</DialogFieldLabel>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Assign an owner and estimate for each step. Leave blank to fill in later.
            </p>
            <div className="flex items-center gap-2 rounded-md bg-slate-50 p-2 text-xs dark:bg-slate-800/50">
              <span className="shrink-0 text-slate-500 dark:text-slate-400">Apply to all:</span>
              <StepAssigneePicker
                users={users}
                selectedUuid={undefined}
                onPick={applyToAllAssignee}
                ariaLabel="Apply assignee to all steps"
              />
              <Input
                className="h-7 px-1.5 py-0.5 text-xs"
                style={{ width: '6rem' }}
                placeholder="5h 30m"
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v) applyToAllEstimate(v);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const v = (e.target as HTMLInputElement).value.trim();
                    if (v) applyToAllEstimate(v);
                  }
                }}
                title="Formats: 5m, 5h, 5h30m, 1d 2h"
              />
            </div>
            <div className="space-y-3 rounded-md border border-slate-200 p-2 dark:border-slate-700">
              {GROUPED_WORKING_STEPS.map(({ phase, steps }) => (
                <div key={phase} className="space-y-1">
                  <div className="flex items-center gap-2 px-1">
                    <span className={`rounded px-2 py-0.5 text-xs font-medium uppercase tracking-wide ${PHASE_CHIP_TONE[phase]}`}>
                      {PHASE_LABELS[phase]}
                    </span>
                  </div>
                  {steps.map((stepKey) => {
                    const draft = stepDrafts[stepKey];
                    return (
                      <StepRow
                        key={stepKey}
                        stepKey={stepKey}
                        users={users}
                        assigneeUuid={draft?.assigneeUuid}
                        estimateText={draft?.estimateText ?? ''}
                        onAssigneeChange={(uuid) => updateStep(stepKey, { assigneeUuid: uuid })}
                        onEstimateChange={(text) => updateStep(stepKey, { estimateText: text })}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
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

function StepRow({
  stepKey,
  users,
  assigneeUuid,
  estimateText,
  onAssigneeChange,
  onEstimateChange,
}: {
  stepKey: LifecycleStepKey;
  users: User[];
  assigneeUuid: string | undefined;
  estimateText: string;
  onAssigneeChange: (uuid: string | undefined) => void;
  onEstimateChange: (text: string) => void;
}) {
  const label = LIFECYCLE_STEP_LABELS[stepKey];
  const mins = estimateText.trim() ? parseDurationToMinutes(estimateText.trim()) : null;
  const hint = mins !== null && mins !== undefined ? formatDuration(mins) : null;

  return (
    <div
      data-cy={`create-task-step-row-${stepKey}`}
      className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
    >
      <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-200">{label}</span>
      <Input
        data-cy={`create-task-step-estimate-${stepKey}`}
        className="h-7 shrink-0 px-1.5 py-0.5 text-xs"
        style={{ width: '6rem' }}
        value={estimateText}
        onChange={(e) => onEstimateChange(e.target.value)}
        placeholder="Est."
        title={hint ? `Parses to ${hint}` : 'Formats: 5m, 5h, 5h30m, 1d 2h'}
      />
      <StepAssigneePicker
        users={users}
        selectedUuid={assigneeUuid}
        onPick={onAssigneeChange}
        ariaLabel={`Assignee for ${label}`}
        dataCy={`create-task-step-assignee-${stepKey}`}
      />
    </div>
  );
}

function StepAssigneePicker({
  users,
  selectedUuid,
  onPick,
  ariaLabel,
  dataCy,
}: {
  users: User[];
  selectedUuid: string | undefined;
  onPick: (uuid: string | undefined) => void;
  ariaLabel: string;
  dataCy?: string;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const selected = useMemo(
    () => users.find((u) => u.uuid === selectedUuid),
    [users, selectedUuid],
  );

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const WIDTH = 192;
    const MARGIN = 8;
    const left = Math.min(
      Math.max(MARGIN, rect.right - WIDTH),
      window.innerWidth - WIDTH - MARGIN,
    );
    const top = rect.bottom + 4;
    setPosition({ top, left });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (buttonRef.current?.contains(t)) return;
      if (popoverRef.current?.contains(t)) return;
      close();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') close();
    }
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);

  return (
    <div className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-label={ariaLabel}
        data-cy={dataCy}
        onClick={() => setOpen((v) => !v)}
        className="shrink-0 rounded-full hover:ring-2 hover:ring-brand-300"
      >
        {selected ? (
          <Avatar
            name={`${selected.firstName} ${selected.lastName}`}
            src={selected.avatarUrl}
            size="sm"
          />
        ) : (
          <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-slate-400 text-xs text-slate-500 dark:border-slate-500 dark:text-slate-400">
            +
          </span>
        )}
      </button>
      {open && position && createPortal(
        <div
          ref={popoverRef}
          style={{ position: 'fixed', top: position.top, left: position.left, width: 192 }}
          className="z-[60] rounded-md border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-800"
        >
          <ul className="max-h-60 overflow-auto">
            {selected && (
              <li>
                <button
                  type="button"
                  onClick={() => { onPick(undefined); setOpen(false); }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1 text-sm text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-slate-400 text-xs dark:border-slate-500">—</span>
                  <span>Unassign</span>
                </button>
              </li>
            )}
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
        </div>,
        document.body,
      )}
    </div>
  );
}

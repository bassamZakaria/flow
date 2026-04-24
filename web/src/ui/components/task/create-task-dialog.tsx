import { useCallback, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogFieldLabel } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Input, Select, Textarea } from '@/ui/primitives/input';
import { useCreateTask } from '@/core/hooks/use-tasks';
import { useUsers } from '@/core/hooks/use-users';
import { apiClient } from '@/core/api/client';
import {
  LIFECYCLE_STEP_ORDER,
  LifecycleStepKey,
  PENDING_STEPS,
  ProjectList,
  TaskPriority,
  User,
} from '@/core/types/domain';
import { PriorityChip } from '@/ui/components/shared/form-fields';
import { Avatar } from '@/ui/components/shared/avatar';
import { useClickOutside } from '@/core/hooks/use-click-outside';
import { LIFECYCLE_STEP_LABELS } from './lifecycle-labels';
import { formatDuration, parseDurationToMinutes } from '@/core/utils/formatters';

interface Props {
  projectUuid: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type StepDraft = { assigneeUuid?: string; estimateText: string };

const PENDING_SET = new Set<LifecycleStepKey>(PENDING_STEPS);
const WORKING_STEPS: LifecycleStepKey[] = LIFECYCLE_STEP_ORDER.filter(
  (s) => !PENDING_SET.has(s) && s !== LifecycleStepKey.Deployed,
);

export function CreateTaskDialog({ projectUuid, open, onOpenChange }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('TASK');
  const [priority, setPriority] = useState<TaskPriority>(TaskPriority.None);
  const [listUuid, setListUuid] = useState('');
  const [stepDrafts, setStepDrafts] = useState<Record<string, StepDraft>>({});
  const createTask = useCreateTask();
  const { data: usersData } = useUsers();

  const { data: lists } = useQuery({
    queryKey: ['project-lists', projectUuid],
    queryFn: () => apiClient.get<ProjectList[]>(`/projects/${projectUuid}/lists`),
    enabled: !!projectUuid,
  });
  const users = usersData?.items ?? [];
  const showLifecycle = type === 'TASK' || type === 'BUG';

  function resetForm() {
    setTitle('');
    setDescription('');
    setType('TASK');
    setPriority(TaskPriority.None);
    setListUuid('');
    setStepDrafts({});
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
    if (!title.trim()) return;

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
      projectListUuid: listUuid || undefined,
      ...(lifecycleSteps && lifecycleSteps.length ? { lifecycleSteps } : {}),
    });
    resetForm();
    onOpenChange(false);
  }

  const canSubmit = !!title.trim() && !createTask.isPending;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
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
          <div className="sm:col-span-2">
            <DialogFieldLabel>List</DialogFieldLabel>
            <Select value={listUuid} onChange={(e) => setListUuid(e.target.value)}>
              <option value="">No list</option>
              {(lists ?? []).map((l) => (
                <option key={l.uuid} value={l.uuid}>{l.name}</option>
              ))}
            </Select>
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
                className="h-7 w-24 px-1.5 py-0.5 text-xs"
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
            <div className="max-h-64 space-y-1 overflow-auto rounded-md border border-slate-200 p-1 dark:border-slate-700">
              {WORKING_STEPS.map((stepKey) => {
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
        className="h-7 w-24 shrink-0 px-1.5 py-0.5 text-xs"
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
  const containerRef = useClickOutside<HTMLDivElement>(close, open);
  const selected = useMemo(
    () => users.find((u) => u.uuid === selectedUuid),
    [users, selectedUuid],
  );

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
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
      {open && (
        <div className="absolute right-0 z-50 mt-1 w-48 rounded-md border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-800">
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
        </div>
      )}
    </div>
  );
}

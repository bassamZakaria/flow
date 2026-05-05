import { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogFieldLabel,
  Button,
  Input,
  Select,
  Textarea,
  Skeleton,
  EmptyState,
} from '@/ui/primitives';
import { useCreateTask } from '@/core/hooks/use-tasks';
import { useUsers } from '@/core/hooks/use-users';
import { useSpaces } from '@/core/hooks/use-spaces';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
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
}

type StepFormEntry = { assigneeUuid?: string; estimatedHours?: number };

export function CreateTaskDialog({ projectUuid: initialProjectUuid, open, onOpenChange }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('TASK');
  const [priority, setPriority] = useState<TaskPriority>(TaskPriority.None);
  const [spaceUuid, setSpaceUuid] = useState('');
  const [projectUuid, setProjectUuid] = useState(initialProjectUuid ?? '');
  const [stepEntries, setStepEntries] = useState<Record<string, StepFormEntry>>({});
  const [planExpanded, setPlanExpanded] = useState(false);

  const createTask = useCreateTask();
  const { workspace } = useCurrentWorkspace();
  const workspaceUuid = workspace?.uuid;
  const { data: spacesData } = useSpaces(workspaceUuid);
  const spaces = spacesData?.items ?? [];
  const { data: projectsData } = useProjectsForWorkspace(workspaceUuid);
  const allProjects = projectsData?.items ?? [];

  const { data: assignment } = useProjectWorkflowAssignment(projectUuid, !!projectUuid);
  const versionUuid = assignment?.workflowVersion?.uuid;
  const treeQuery = useWorkflowVersionTree(versionUuid, !!versionUuid);
  const { data: usersData } = useUsers();
  const workspaceUsers = usersData?.items ?? [];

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

  const projectsForSpace = useMemo(() => {
    if (!spaceUuid) return [];
    const sid = spaceIdByUuid.get(spaceUuid);
    if (sid == null) return [];
    return allProjects.filter((p) => p.spaceId === sid);
  }, [allProjects, spaceUuid, spaceIdByUuid]);

  function resetForm() {
    setTitle('');
    setDescription('');
    setType('TASK');
    setPriority(TaskPriority.None);
    setSpaceUuid('');
    setProjectUuid(initialProjectUuid ?? '');
    setStepEntries({});
    setPlanExpanded(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !projectUuid) return;

    const lifecycleSteps = Object.entries(stepEntries)
      .filter(([, v]) => v.assigneeUuid || typeof v.estimatedHours === 'number')
      .map(([stepUuid, v]) => ({
        stepUuid,
        ...(v.assigneeUuid ? { assigneeUuids: [v.assigneeUuid] } : {}),
        ...(typeof v.estimatedHours === 'number'
          ? { estimatedMinutes: Math.round(v.estimatedHours * 60) }
          : {}),
      }));

    await createTask.mutateAsync({
      projectUuid,
      title: title.trim(),
      description: description.trim() || undefined,
      type,
      priority,
      ...(lifecycleSteps.length ? { lifecycleSteps } : {}),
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

        {projectUuid && (
          <LifecyclePlanSection
            expanded={planExpanded}
            onToggle={() => setPlanExpanded((v) => !v)}
            treeLoading={treeQuery.isLoading}
            treeError={treeQuery.error as Error | null}
            assignmentMissing={!!projectUuid && !treeQuery.isLoading && !versionUuid}
            phases={treeQuery.data?.phases ?? []}
            steps={treeQuery.data?.steps ?? []}
            users={workspaceUsers}
            entries={stepEntries}
            onEntryChange={(stepUuid, patch) =>
              setStepEntries((prev) => ({ ...prev, [stepUuid]: { ...prev[stepUuid], ...patch } }))
            }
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
  expanded: boolean;
  onToggle: () => void;
  treeLoading: boolean;
  treeError: Error | null;
  assignmentMissing: boolean;
  phases: WorkflowPhase[];
  steps: WorkflowStep[];
  users: User[];
  entries: Record<string, { assigneeUuid?: string; estimatedHours?: number }>;
  onEntryChange: (stepUuid: string, patch: { assigneeUuid?: string; estimatedHours?: number }) => void;
}

function LifecyclePlanSection({
  expanded,
  onToggle,
  treeLoading,
  treeError,
  assignmentMissing,
  phases,
  steps,
  users,
  entries,
  onEntryChange,
}: LifecyclePlanSectionProps) {
  const planSteps = steps.filter((s) => s.behaviorKind !== WorkflowStepBehavior.Terminal);
  const planned = planSteps.filter((s) => {
    const e = entries[s.uuid];
    return !!e?.assigneeUuid && typeof e?.estimatedHours === 'number';
  }).length;
  const missing = planSteps.length - planned;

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

  return (
    <div className="rounded-md border border-slate-200 dark:border-slate-700">
      <button
        type="button"
        data-cy="plan-this-task-toggle"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls="plan-this-task-panel"
        className="flex w-full items-center justify-between px-3 py-2 text-sm"
      >
        <span className="font-medium">
          Plan this task{' '}
          <span className="text-slate-500">
            ({planned} of {planSteps.length} steps planned)
          </span>
        </span>
        <span className="text-slate-500">{expanded ? '▾' : '▸'}</span>
      </button>
      {expanded && (
        <div id="plan-this-task-panel" className="border-t border-slate-200 px-3 py-3 dark:border-slate-700">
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
              {missing > 0 && (
                <p className="mb-3 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-700 dark:bg-amber-900/20 dark:text-amber-300">
                  {missing} step{missing === 1 ? '' : 's'} have no assignee or estimate.
                </p>
              )}
              <div className="space-y-3">
                {orderedPhases.map((phase) => (
                  <div key={phase.uuid}>
                    <p className="mb-1 text-xs uppercase tracking-wide text-slate-500">{phase.name}</p>
                    <ul className="space-y-1">
                      {(stepsByPhase.get(phase.uuid) ?? []).map((step) => {
                        if (step.behaviorKind === WorkflowStepBehavior.Terminal) {
                          return (
                            <li key={step.uuid} className="flex items-center gap-2 px-1 py-1 text-sm text-slate-500">
                              <span className="min-w-0 flex-1 truncate">{step.name}</span>
                              <span className="shrink-0 text-xs italic">End state</span>
                            </li>
                          );
                        }
                        const entry = entries[step.uuid] ?? {};
                        return (
                          <li
                            key={step.uuid}
                            data-cy="plan-step-row"
                            data-step-uuid={step.uuid}
                            className="flex items-center gap-2 px-1 py-1 text-sm"
                          >
                            <span className="min-w-0 flex-1 truncate">{step.name}</span>
                            <Select
                              data-cy="plan-step-assignee"
                              aria-label={`Assignee for ${step.name}`}
                              className="min-w-0 flex-1"
                              value={entry.assigneeUuid ?? ''}
                              onChange={(e) =>
                                onEntryChange(step.uuid, { assigneeUuid: e.target.value || undefined })
                              }
                            >
                              <option value="">Assignee…</option>
                              {users.map((u) => {
                                const label = `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.email;
                                return (
                                  <option key={u.uuid} value={u.uuid}>
                                    {label}
                                  </option>
                                );
                              })}
                            </Select>
                            <Input
                              data-cy="plan-step-estimate"
                              aria-label={`Estimate in hours for ${step.name}`}
                              className="w-20 shrink-0"
                              type="number"
                              min={0}
                              step={0.5}
                              placeholder="h"
                              value={entry.estimatedHours ?? ''}
                              onChange={(e) => {
                                const raw = e.target.value;
                                const n = raw === '' ? undefined : Number(raw);
                                onEntryChange(step.uuid, {
                                  estimatedHours: typeof n === 'number' && Number.isFinite(n) ? n : undefined,
                                });
                              }}
                            />
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import { ArrowRight, Clock, Play, Square } from 'lucide-react';
import { Task, TaskPhase } from '@/core/types/domain';
import { Badge } from '../shared/badge';
import { PhaseStepList } from './phase-step-list';
import {
  formatDate,
  formatDuration,
  formatTaskNumber,
  humanizeStatus,
  statusColor,
} from '@/core/utils/formatters';
import { usePhasesForTask, useTransitionPhase } from '@/core/hooks/use-phases';
import { useUpdateTask } from '@/core/hooks/use-tasks';
import { useUsers } from '@/core/hooks/use-users';
import { useRunningTimer, useStartTimer, useStopTimer } from '@/core/hooks/use-timer';
import { getNextStatuses, isPhaseComplete } from '@/core/utils/phase-transitions';
import { Dialog } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Select, Input, Textarea } from '@/ui/primitives/input';

interface Props {
  task: Task | null;
  projectKey: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TaskDetailPanel({ task, projectKey, open, onOpenChange }: Props) {
  const { data: phases } = usePhasesForTask(task?.uuid);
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

  if (!task) return null;

  function saveTitle() {
    if (titleDraft.trim() && titleDraft.trim() !== task!.title) {
      updateTask.mutate({ uuid: task!.uuid, patch: { title: titleDraft.trim() } });
    }
    setEditingTitle(false);
  }

  function saveDesc() {
    updateTask.mutate({ uuid: task!.uuid, patch: { description: descDraft } as Record<string, unknown> });
    setEditingDesc(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={formatTaskNumber(projectKey, task.taskNumber)} size="xl">
      <div className="space-y-5">
        {/* Title — click to edit */}
        {editingTitle ? (
          <Input
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => e.key === 'Enter' && saveTitle()}
            autoFocus
            className="text-xl font-semibold"
          />
        ) : (
          <h3
            className="cursor-pointer text-xl font-semibold text-slate-900 hover:text-brand"
            onClick={() => { setTitleDraft(task.title); setEditingTitle(true); }}
            title="Click to edit title"
          >
            {task.title}
          </h3>
        )}

        {/* Controls row */}
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={task.priority}
            onChange={(e) => updateTask.mutate({ uuid: task.uuid, patch: { priority: e.target.value } as Record<string, unknown> })}
            className="h-8 w-28 text-xs"
          >
            <option value="NONE">None</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="URGENT">Urgent</option>
          </Select>

          {/* Assignee picker */}
          <Select
            value={task.assignee?.uuid ?? ''}
            onChange={(e) => {
              if (e.target.value) {
                updateTask.mutate({ uuid: task.uuid, patch: { assigneeUuid: e.target.value } as Record<string, unknown> });
              }
            }}
            className="h-8 w-36 text-xs"
            aria-label="Assignee"
          >
            <option value="">Unassigned</option>
            {users.map((u) => (
              <option key={u.uuid} value={u.uuid}>{u.firstName} {u.lastName}</option>
            ))}
          </Select>

          <Badge tone={statusColor(task.overallStatus)}>{humanizeStatus(task.overallStatus)}</Badge>
          <Badge>{task.type}</Badge>
          {task.dueDate && <Badge>Due {formatDate(task.dueDate)}</Badge>}
          <Badge>Est: {formatDuration(task.estimatedTotalMinutes)}</Badge>

          <div className="ml-auto flex items-center gap-2">
            {isTimerForThisTask ? (
              <Button
                size="sm"
                variant="danger"
                onClick={() => stopTimer.mutate(runningTimer!.uuid)}
                disabled={stopTimer.isPending}
              >
                <Square size={12} /> Stop timer
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  if (firstUser && task) {
                    startTimer.mutate({ taskUuid: task.uuid, userUuid: firstUser.uuid });
                  }
                }}
                disabled={startTimer.isPending || !firstUser}
              >
                <Play size={12} /> Start timer
              </Button>
            )}
            {isTimerForThisTask && (
              <span className="flex items-center gap-1 text-xs text-blue-600">
                <Clock size={12} />
                Since {new Date(runningTimer!.startTime).toLocaleTimeString()}
              </span>
            )}
          </div>
        </div>

        {/* Description — click to edit */}
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Description</div>
          {editingDesc ? (
            <div className="mt-1">
              <Textarea value={descDraft} onChange={(e) => setDescDraft(e.target.value)} autoFocus />
              <div className="mt-1 flex gap-2">
                <Button size="sm" onClick={saveDesc}>Save</Button>
                <Button size="sm" variant="ghost" onClick={() => setEditingDesc(false)}>Cancel</Button>
              </div>
            </div>
          ) : (
            <div
              className="mt-1 min-h-[40px] cursor-pointer whitespace-pre-wrap rounded border border-transparent p-1 text-sm text-slate-700 hover:border-slate-200 hover:bg-slate-50"
              onClick={() => { setDescDraft(task.description ?? ''); setEditingDesc(true); }}
              title="Click to edit"
            >
              {task.description || <span className="text-slate-400">Click to add description…</span>}
            </div>
          )}
        </div>

        {/* Phases with transition controls */}
        {phases && phases.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {phases.map((phase: TaskPhase) => (
              <PhaseCard key={phase.uuid} phase={phase} />
            ))}
          </div>
        )}

        {phases && phases.length === 0 && (
          <div className="rounded-md border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">
            Epic task — no phase lifecycle.
          </div>
        )}
      </div>
    </Dialog>
  );
}

function PhaseCard({ phase }: { phase: TaskPhase }) {
  const transition = useTransitionPhase();
  const nextStatuses = getNextStatuses(phase.phaseType, phase.status);
  const completed = isPhaseComplete(phase.status);

  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <div className="text-sm font-semibold text-slate-900">{phase.phaseType}</div>
        <Badge tone={completed ? 'bg-green-100 text-green-700' : undefined}>
          {humanizeStatus(phase.status)}
        </Badge>
      </div>

      <PhaseStepList steps={phase.steps} />

      {nextStatuses.length > 0 && (
        <div className="mt-3 border-t border-slate-200 pt-3">
          <div className="mb-1.5 text-xs font-medium text-slate-500">Advance to:</div>
          <div className="flex flex-wrap gap-1.5">
            {nextStatuses.map((status) => (
              <Button
                key={status}
                size="sm"
                variant={status.includes('COMPLETED') ? 'primary' : 'secondary'}
                onClick={() => transition.mutate({ phaseUuid: phase.uuid, toStatus: status })}
                disabled={transition.isPending}
                className="text-xs"
              >
                {humanizeStatus(status)} <ArrowRight size={12} />
              </Button>
            ))}
          </div>
          {transition.isError && (
            <div className="mt-1.5 text-xs text-red-600">
              {(transition.error as Error).message}
            </div>
          )}
        </div>
      )}

      {phase.reviewRounds && phase.reviewRounds.length > 0 && (
        <div className="mt-2 border-t border-slate-200 pt-2">
          <div className="text-xs font-medium uppercase text-slate-500">Review rounds</div>
          <ul className="mt-1 space-y-1 text-xs text-slate-600">
            {phase.reviewRounds.map((r) => (
              <li key={r.uuid} className="flex items-center justify-between">
                <span>Round {r.roundNumber}</span>
                <Badge>{humanizeStatus(r.status)}</Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

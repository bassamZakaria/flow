import { Task, TaskPhase } from '@/core/types/domain';
import { Badge } from '../shared/badge';
import { PhaseStepList } from './phase-step-list';
import { formatDate, formatDuration, formatTaskNumber, humanizeStatus, priorityColor, statusColor } from '@/core/utils/formatters';
import { usePhasesForTask } from '@/core/hooks/use-phases';
import { Dialog } from '@/ui/primitives/dialog';

interface Props {
  task: Task | null;
  projectKey: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TaskDetailPanel({ task, projectKey, open, onOpenChange }: Props) {
  const { data: phases } = usePhasesForTask(task?.uuid);

  if (!task) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={formatTaskNumber(projectKey, task.taskNumber)} size="xl">
      <div className="space-y-5">
        <div>
          <h3 className="text-xl font-semibold text-slate-900">{task.title}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone={statusColor(task.overallStatus)}>{humanizeStatus(task.overallStatus)}</Badge>
            <Badge tone={priorityColor(task.priority)}>{humanizeStatus(task.priority)}</Badge>
            <Badge>{task.type}</Badge>
            {task.dueDate && <Badge>Due {formatDate(task.dueDate)}</Badge>}
            <Badge>Est: {formatDuration(task.estimatedTotalMinutes)}</Badge>
          </div>
        </div>

        {task.description && (
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Description</div>
            <div className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{task.description}</div>
          </div>
        )}

        {phases && phases.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {phases.map((phase: TaskPhase) => (
              <div key={phase.uuid} className="rounded-md border border-slate-200 bg-slate-50 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <div className="text-sm font-semibold text-slate-900">{phase.phaseType}</div>
                  <Badge>{humanizeStatus(phase.status)}</Badge>
                </div>
                <PhaseStepList steps={phase.steps} />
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

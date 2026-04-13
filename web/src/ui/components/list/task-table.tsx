import { Task, TaskPhase } from '@/core/types/domain';
import { Badge } from '../shared/badge';
import { Avatar } from '../shared/avatar';
import {
  formatDate,
  formatDuration,
  formatTaskNumber,
  humanizeStatus,
  priorityColor,
  statusColor,
} from '@/core/utils/formatters';
import { useState } from 'react';
import { usePhasesForTask } from '@/core/hooks/use-phases';
import { PhaseStepList } from '../task/phase-step-list';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface Props {
  tasks: Task[];
  projectKey: string;
  onRowClick?: (task: Task) => void;
}

export function TaskTable({ tasks, projectKey, onRowClick }: Props) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  function toggle(uuid: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(uuid)) next.delete(uuid);
      else next.add(uuid);
      return next;
    });
  }

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
          <tr>
            <th className="w-10 px-3 py-2"></th>
            <th className="w-24 px-3 py-2">Key</th>
            <th className="px-3 py-2">Title</th>
            <th className="w-24 px-3 py-2">Type</th>
            <th className="w-28 px-3 py-2">Status</th>
            <th className="w-28 px-3 py-2">Priority</th>
            <th className="w-28 px-3 py-2">Assignee</th>
            <th className="w-24 px-3 py-2">Est.</th>
            <th className="w-28 px-3 py-2">Due</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => (
            <TaskRow
              key={task.uuid}
              task={task}
              projectKey={projectKey}
              expanded={expanded.has(task.uuid)}
              onToggle={() => toggle(task.uuid)}
              onClick={() => onRowClick?.(task)}
            />
          ))}
          {tasks.length === 0 && (
            <tr>
              <td colSpan={9} className="px-6 py-10 text-center text-sm text-slate-500">
                No tasks yet
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function TaskRow({
  task,
  projectKey,
  expanded,
  onToggle,
  onClick,
}: {
  task: Task;
  projectKey: string;
  expanded: boolean;
  onToggle: () => void;
  onClick: () => void;
}) {
  const { data: phases } = usePhasesForTask(expanded ? task.uuid : undefined);

  return (
    <>
      <tr className="border-t border-slate-100 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/50">
        <td className="px-3 py-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggle();
            }}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-brand"
            aria-expanded={expanded}
            aria-label={`${expanded ? 'Collapse' : 'Expand'} ${task.title}`}
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        </td>
        <td className="px-3 py-2 font-mono text-xs text-slate-500">
          {formatTaskNumber(projectKey, task.taskNumber)}
        </td>
        <td className="cursor-pointer px-3 py-2 font-medium text-slate-900 dark:text-slate-100" onClick={onClick}>
          {task.title}
        </td>
        <td className="px-3 py-2 text-xs text-slate-600">{task.type}</td>
        <td className="px-3 py-2">
          <Badge tone={statusColor(task.overallStatus)}>{humanizeStatus(task.overallStatus)}</Badge>
        </td>
        <td className="px-3 py-2">
          <Badge tone={priorityColor(task.priority)}>{humanizeStatus(task.priority)}</Badge>
        </td>
        <td className="px-3 py-2">
          {task.assignee ? (
            <div className="flex items-center gap-1.5">
              <Avatar name={`${task.assignee.firstName} ${task.assignee.lastName}`} size="sm" />
              <span className="text-xs text-slate-600 dark:text-slate-400">{task.assignee.firstName}</span>
            </div>
          ) : (
            <span className="text-xs text-slate-400">—</span>
          )}
        </td>
        <td className="px-3 py-2 text-xs text-slate-600">{formatDuration(task.estimatedTotalMinutes)}</td>
        <td className="px-3 py-2 text-xs text-slate-600">{formatDate(task.dueDate)}</td>
      </tr>
      {expanded && phases && (
        <tr className="border-t border-slate-100 bg-slate-50/40">
          <td colSpan={9} className="px-10 py-3">
            <div className="grid gap-4 md:grid-cols-2">
              {phases.map((phase: TaskPhase) => (
                <div key={phase.uuid} className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {phase.phaseType}
                    </span>
                    <Badge>{humanizeStatus(phase.status)}</Badge>
                  </div>
                  <PhaseStepList steps={phase.steps} />
                </div>
              ))}
              {phases.length === 0 && (
                <div className="col-span-2 text-xs text-slate-500">
                  Epic task — no phases.
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

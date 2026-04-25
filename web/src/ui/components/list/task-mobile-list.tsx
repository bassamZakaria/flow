import { Calendar as CalendarIcon, AlertTriangle } from 'lucide-react';
import type { Task } from '@/core/types/domain';
import { Badge } from '@/ui/components/shared/badge';
import { Avatar } from '@/ui/components/shared/avatar';
import { InlineTimerButton } from '@/ui/components/shared/inline-timer-button';
import { formatDate, formatTaskNumber, displayStatus } from '@/core/utils/formatters';



interface Props {
  tasks: Task[];
  projectKey: string;
  onRowClick?: (task: Task) => void;
}

function priorityDotClass(priority: string): string {
  switch (priority) {
    case 'URGENT':
      return 'bg-red-500';
    case 'HIGH':
      return 'bg-orange-500';
    case 'MEDIUM':
      return 'bg-amber-500';
    case 'LOW':
      return 'bg-blue-400';
    default:
      return 'bg-slate-300 dark:bg-slate-600';
  }
}

function statusBadgeColor(status: string): string {
  switch (status) {
    case 'DONE':
      return 'bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-300';
    case 'ACTIVE':
      return 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300';
    case 'CANCELLED':
      return 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400';
    default:
      return 'bg-slate-50 text-slate-700 dark:bg-slate-700/40 dark:text-slate-300';
  }
}

export function TaskMobileList({ tasks, projectKey, onRowClick }: Props) {
  if (tasks.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
        No tasks match the current filters.
      </div>
    );
  }
  return (
    <ul className="space-y-2" data-cy="task-mobile-list">
      {tasks.map((task) => {
        const isOverdue =
          !!task.dueDate && task.overallStatus !== 'DONE' && task.overallStatus !== 'CANCELLED' && new Date(task.dueDate) < new Date();
        return (
          <li key={task.uuid}>
            <button
              type="button"
              onClick={() => onRowClick?.(task)}
              className="flex w-full flex-col gap-1.5 rounded-lg border border-slate-200 bg-white p-3 text-left shadow-sm transition-colors hover:bg-slate-50 active:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700/40 dark:active:bg-slate-700"
            >
              <div className="flex items-start gap-2">
                <span
                  className={`mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full ${priorityDotClass(task.priority)}`}
                  aria-label={`Priority ${task.priority}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="shrink-0 font-mono">{formatTaskNumber(projectKey, task.taskNumber)}</span>
                    {isOverdue && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 text-red-600 dark:text-red-400">
                        <AlertTriangle size={11} /> Overdue
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 line-clamp-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                    {task.title}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pl-4">
                <Badge className={`${statusBadgeColor(task.overallStatus)} shrink-0`}>
                  {displayStatus(task).label}
                </Badge>
                {task.assignees && task.assignees.length > 0 && (
                  <div className="flex shrink-0 -space-x-1">
                    {task.assignees.slice(0, 3).map((u) => (
                      <Avatar
                        key={u.uuid}
                        name={`${u.firstName} ${u.lastName}`}
                        src={u.avatarUrl}
                        size="sm"
                      />
                    ))}
                  </div>
                )}
                {task.dueDate && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                    <CalendarIcon size={11} /> {formatDate(task.dueDate)}
                  </span>
                )}
                <span className="ml-auto" onClick={(e) => e.stopPropagation()}>
                  <InlineTimerButton taskUuid={task.uuid} size="xs" />
                </span>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

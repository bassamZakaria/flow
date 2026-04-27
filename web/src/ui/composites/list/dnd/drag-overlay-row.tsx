import type { Task } from '@/core/types/domain';
import { formatTaskNumber } from '@/core/utils/formatters';
import { TaskTypeIcon } from '../../shared/task-type-icon';

/**
 * Compact preview rendered in @dnd-kit's DragOverlay while dragging a list row.
 */
export function DragOverlayRow({
  task,
  projectKey,
}: {
  task: Task;
  projectKey: string;
}) {
  return (
    <div className="pointer-events-none flex max-w-md items-center gap-2 rounded-md border border-brand-400 bg-white px-3 py-2 shadow-2xl opacity-95 dark:border-brand-500 dark:bg-slate-800">
      <TaskTypeIcon type={task.type} size={14} />
      <span className="shrink-0 font-mono text-xs text-slate-500 dark:text-slate-400">
        {formatTaskNumber(projectKey, task.taskNumber)}
      </span>
      <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
        {task.title}
      </span>
    </div>
  );
}

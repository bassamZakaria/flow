import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Task } from '@/core/types/domain';
import { Badge } from '../shared/badge';
import { Avatar } from '../shared/avatar';
import { formatDate, formatTaskNumber, humanizeStatus, priorityColor } from '@/core/utils/formatters';
import { GripVertical } from 'lucide-react';

interface Props {
  task: Task;
  projectKey: string;
  onClick?: () => void;
}

export function TaskCard({ task, projectKey, onClick }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.uuid,
    data: { type: 'task', task },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="group cursor-pointer rounded-md border border-slate-200 bg-white p-3 shadow-sm hover:border-brand-500 hover:shadow dark:border-slate-700 dark:bg-slate-800 dark:hover:border-brand-400"
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-mono">{formatTaskNumber(projectKey, task.taskNumber)}</span>
            <Badge tone={priorityColor(task.priority)}>{humanizeStatus(task.priority)}</Badge>
          </div>
          <div className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">{task.title}</div>
        </div>
        <button
          className="cursor-grab text-slate-300 opacity-0 transition-opacity group-hover:opacity-100 active:cursor-grabbing"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          aria-label="Drag handle"
        >
          <GripVertical size={16} />
        </button>
      </div>

      <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <span>{task.type}</span>
          {task.dueDate && <span>Due {formatDate(task.dueDate)}</span>}
        </div>
        {task.assignee && (
          <Avatar
            name={`${task.assignee.firstName} ${task.assignee.lastName}`}
            src={task.assignee.avatarUrl}
            size="sm"
          />
        )}
      </div>
    </div>
  );
}

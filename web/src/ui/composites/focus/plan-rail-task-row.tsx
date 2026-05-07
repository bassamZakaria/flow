import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import clsx from 'clsx';
import { Icon } from '@/ui/atoms';
import type { Task } from '@/core/types/domain';

export interface PlanRailTaskRowProps {
  task: Task;
}

export function PlanRailTaskRow({ task }: PlanRailTaskRowProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `task:${task.uuid}`,
    data: { kind: 'task', taskUuid: task.uuid, taskTitle: task.title },
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      {...attributes}
      {...listeners}
      aria-roledescription="draggable"
      aria-label={`Drag task ${task.title} to today`}
      className={clsx(
        'flex cursor-grab items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-sm shadow-sm transition-colors',
        'hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600',
        isDragging && 'opacity-50',
      )}
    >
      <Icon name="GripVertical" size="sm" className="text-slate-400" />
      <span className="min-w-0 flex-1 truncate">{task.title}</span>
    </li>
  );
}

import { Bug, CheckSquare, Layers } from 'lucide-react';
import type { TaskType } from '@/core/types/domain';

export interface TaskTypeMeta {
  Icon: typeof Layers;
  colorClass: string;
  label: string;
}

export function taskTypeMeta(type: TaskType | string): TaskTypeMeta {
  switch (type) {
    case 'EPIC':
      return { Icon: Layers, colorClass: 'text-violet-500 dark:text-violet-400', label: 'Epic' };
    case 'BUG':
      return { Icon: Bug, colorClass: 'text-red-500 dark:text-red-400', label: 'Bug' };
    case 'TASK':
    default:
      return { Icon: CheckSquare, colorClass: 'text-slate-500 dark:text-slate-400', label: 'Task' };
  }
}

interface Props {
  type: TaskType | string;
  size?: number;
  className?: string;
  title?: boolean;
}

export function TaskTypeIcon({ type, size = 14, className, title = true }: Props) {
  const { Icon, colorClass, label } = taskTypeMeta(type);
  return (
    <Icon
      size={size}
      className={`shrink-0 ${colorClass}${className ? ` ${className}` : ''}`}
      aria-label={title ? label : undefined}
      aria-hidden={title ? undefined : true}
    />
  );
}

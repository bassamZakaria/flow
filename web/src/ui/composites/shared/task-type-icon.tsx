import { Icon, type IconName } from '@/ui/atoms';
import type { TaskType } from '@/core/types/domain';

export interface TaskTypeMeta {
  iconName: IconName;
  colorClass: string;
  label: string;
}

export function taskTypeMeta(type: TaskType | string): TaskTypeMeta {
  switch (type) {
    case 'EPIC':
      return { iconName: 'Layers', colorClass: 'text-violet-500 dark:text-violet-400', label: 'Epic' };
    case 'BUG':
      return { iconName: 'Bug', colorClass: 'text-red-500 dark:text-red-400', label: 'Bug' };
    case 'TASK':
    default:
      return { iconName: 'CheckSquare', colorClass: 'text-slate-500 dark:text-slate-400', label: 'Task' };
  }
}

interface Props {
  type: TaskType | string;
  size?: number;
  className?: string;
  title?: boolean;
}

export function TaskTypeIcon({ type, size = 14, className, title = true }: Props) {
  const { iconName, colorClass, label } = taskTypeMeta(type);
  return (
    <Icon
      name={iconName}
      size={size}
      className={`shrink-0 ${colorClass}${className ? ` ${className}` : ''}`}
      decorative={!title}
      aria-label={title ? label : undefined}
    />
  );
}

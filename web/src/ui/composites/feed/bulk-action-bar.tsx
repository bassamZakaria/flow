import { Button, Menu, MenuItem, MenuSeparator } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import { TaskOverallStatus, TaskPriority } from '@/core/types/domain';
import { humanizeStatus } from '@/core/utils/formatters';

export interface BulkActionBarProps {
  /** Number of selected tasks. The bar only renders when this is ≥ 1. */
  count: number;
  pending: boolean;
  onSetStatus: (status: TaskOverallStatus) => void;
  onSetPriority: (priority: TaskPriority) => void;
  onDelete: () => void;
  onClear: () => void;
}

const STATUS_OPTIONS: TaskOverallStatus[] = [
  TaskOverallStatus.Todo,
  TaskOverallStatus.Active,
  TaskOverallStatus.Done,
  TaskOverallStatus.Cancelled,
];

const PRIORITY_OPTIONS: TaskPriority[] = [
  TaskPriority.Urgent,
  TaskPriority.High,
  TaskPriority.Medium,
  TaskPriority.Low,
  TaskPriority.None,
];

export function BulkActionBar({
  count,
  pending,
  onSetStatus,
  onSetPriority,
  onDelete,
  onClear,
}: BulkActionBarProps) {
  if (count < 1) return null;
  return (
    <div
      role="region"
      aria-label={`Bulk actions for ${count} task${count === 1 ? '' : 's'}`}
      className="fixed inset-x-4 bottom-4 z-30 mx-auto flex max-w-3xl items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg dark:border-slate-700 dark:bg-slate-800"
    >
      <span className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-500 text-xs font-semibold text-white">
          {count}
        </span>
        selected
      </span>

      <span aria-hidden className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" />

      <Menu
        align="start"
        trigger={
          <Button variant="secondary" size="sm" disabled={pending}>
            <Icon name="CircleDot" size="sm" />
            Status
            <Icon name="ChevronDown" size="xs" />
          </Button>
        }
      >
        {STATUS_OPTIONS.map((s) => (
          <MenuItem key={s} onClick={() => onSetStatus(s)}>
            {humanizeStatus(s)}
          </MenuItem>
        ))}
      </Menu>

      <Menu
        align="start"
        trigger={
          <Button variant="secondary" size="sm" disabled={pending}>
            <Icon name="Flag" size="sm" />
            Priority
            <Icon name="ChevronDown" size="xs" />
          </Button>
        }
      >
        {PRIORITY_OPTIONS.map((p) => (
          <MenuItem key={p} onClick={() => onSetPriority(p)}>
            {humanizeStatus(p)}
          </MenuItem>
        ))}
      </Menu>

      <span aria-hidden className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" />

      <Menu
        align="start"
        trigger={
          <Button variant="ghost" size="sm" disabled={pending} aria-label="More bulk actions">
            <Icon name="MoreHorizontal" size="sm" />
          </Button>
        }
      >
        <MenuSeparator />
        <MenuItem icon="Trash2" danger onClick={onDelete} disabled={pending}>
          Delete {count} task{count === 1 ? '' : 's'}
        </MenuItem>
      </Menu>

      <div className="ml-auto">
        <Button variant="ghost" size="sm" onClick={onClear} aria-label="Clear selection">
          Clear
        </Button>
      </div>
    </div>
  );
}

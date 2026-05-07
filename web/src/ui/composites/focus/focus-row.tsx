import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import clsx from 'clsx';
import { Icon } from '@/ui/atoms';
import { Badge, Button, Menu, MenuItem, MenuSeparator, NumberInput } from '@/ui/primitives';
import type { DailyPlanItemDto, DailyPlanItemStatus } from '@/core/types/daily-plan';

export interface FocusRowProps {
  item: DailyPlanItemDto;
  isFirst: boolean;
  isLast: boolean;
  onPlannedMinutesChange: (next: number) => void;
  onStartTimer: () => void;
  onStopTimer: () => void;
  onTogglePrivate: () => void;
  onChangeStatus: (next: DailyPlanItemStatus) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
}

const STATUS_LABEL: Record<DailyPlanItemStatus, string> = {
  planned: 'On today',
  done: 'Done',
  carried: 'Rolled over',
  dropped: 'Removed',
};

export function FocusRow({
  item,
  isFirst,
  isLast,
  onPlannedMinutesChange,
  onStartTimer,
  onStopTimer,
  onTogglePrivate,
  onChangeStatus,
  onMoveUp,
  onMoveDown,
  onRemove,
}: FocusRowProps) {
  const sortable = useSortable({ id: item.uuid });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(sortable.transform),
    transition: sortable.transition,
  };

  const taskRef = item.projectKey && item.taskNumber
    ? `${item.projectKey}-${item.taskNumber}`
    : null;
  const titleText = item.isPrivate ? 'Private task' : item.taskTitle;

  return (
    <li
      ref={sortable.setNodeRef}
      style={style}
      className={clsx(
        'flex flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 shadow-sm dark:border-slate-800 dark:bg-slate-900',
        sortable.isDragging && 'opacity-60 ring-2 ring-brand-300 dark:ring-brand-500/50',
      )}
      aria-label={`${titleText}, ${item.plannedMinutes} planned minutes, ${STATUS_LABEL[item.status]}`}
    >
      <button
        type="button"
        {...sortable.attributes}
        {...sortable.listeners}
        aria-roledescription="sortable"
        aria-label={`Reorder ${titleText}`}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 dark:text-slate-500 dark:hover:bg-slate-800"
      >
        <Icon name="GripVertical" size="sm" aria-hidden />
      </button>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex min-w-0 items-center gap-2">
          {taskRef && (
            <span className="shrink-0 font-mono text-xs text-slate-500 dark:text-slate-400">
              {taskRef}
            </span>
          )}
          <span className={clsx('truncate text-sm', item.isPrivate && 'italic text-slate-500 dark:text-slate-400')}>
            {titleText}
          </span>
          {item.isPrivate && (
            <Icon name="EyeOff" size="xs" aria-label="Private" className="shrink-0 text-slate-400" />
          )}
        </div>
        {item.status !== 'planned' && (
          <Badge
            tone={
              item.status === 'done'
                ? 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-500/10'
                : 'text-slate-700 bg-slate-100 dark:text-slate-300 dark:bg-slate-700/40'
            }
            className="self-start"
          >
            {STATUS_LABEL[item.status]}
          </Badge>
        )}
      </div>

      <NumberInput
        value={item.plannedMinutes}
        onChange={onPlannedMinutesChange}
        min={0}
        max={1440}
        step={5}
        label={`Planned minutes for ${titleText}`}
        hideLabel
        className="shrink-0"
      />

      <Button
        variant={item.isRunning ? 'primary' : 'secondary'}
        size="sm"
        aria-pressed={item.isRunning}
        aria-label={item.isRunning ? `Stop timer for ${titleText}` : `Start timer for ${titleText}`}
        onClick={item.isRunning ? onStopTimer : onStartTimer}
        className="shrink-0 whitespace-nowrap"
      >
        <Icon name={item.isRunning ? 'Pause' : 'Play'} size="sm" aria-hidden />
        <span className="ml-1 tabular-nums">{item.actualMinutes}m</span>
      </Button>

      <Menu
        trigger={
          <Button
            variant="ghost"
            size="sm"
            aria-label={`More actions for ${titleText}`}
            className="shrink-0"
          >
            <Icon name="MoreHorizontal" size="sm" aria-hidden />
          </Button>
        }
        align="end"
      >
        <MenuItem onClick={onMoveUp} disabled={isFirst}>
          Move up
        </MenuItem>
        <MenuItem onClick={onMoveDown} disabled={isLast}>
          Move down
        </MenuItem>
        <MenuSeparator />
        <MenuItem onClick={() => onChangeStatus(item.status === 'done' ? 'planned' : 'done')}>
          {item.status === 'done' ? 'Mark not done' : 'Mark done'}
        </MenuItem>
        <MenuItem onClick={() => onChangeStatus('carried')}>Roll over</MenuItem>
        <MenuItem onClick={onTogglePrivate}>
          {item.isPrivate ? 'Make visible to lead' : 'Hide title from lead'}
        </MenuItem>
        <MenuSeparator />
        <MenuItem onClick={onRemove} danger>
          Remove from today
        </MenuItem>
      </Menu>
    </li>
  );
}

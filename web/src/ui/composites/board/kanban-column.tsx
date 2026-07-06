import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Icon } from '@/ui/atoms';
import { useDroppable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { BoardColumn, Task } from '@/core/types/domain';
import { TaskCard } from './task-card';

interface Props {
  column: BoardColumn;
  tasks: Task[];
  projectKey: string;
  projectUuid: string;
  onTaskClick: (task: Task) => void;
  isDragOverlay?: boolean;
}

export function KanbanColumn({ column, tasks, projectKey, projectUuid, onTaskClick }: Props) {
  const {
    attributes,
    listeners,
    setNodeRef: setSortableRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: column.uuid,
    data: { type: 'column', column },
  });

  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: column.uuid,
    data: { type: 'column', column },
  });

  const style = {
    transform: CSS.Transform.toString(transform ? { ...transform, scaleX: 1, scaleY: 1 } : null),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  const overWip = column.wipLimit != null && tasks.length > column.wipLimit;

  return (
    <div
      ref={setSortableRef}
      style={style}
      data-cy="kanban-column"
      data-drag-over={isOver || undefined}
      className={`flex h-full w-72 shrink-0 flex-col overflow-hidden rounded-lg bg-slate-100/70 ring-1 transition-shadow dark:bg-slate-800/40 ${
        isOver
          ? 'ring-2 ring-brand-400 ring-offset-2 ring-offset-slate-50 dark:ring-brand-300 dark:ring-offset-slate-950'
          : 'ring-slate-200 dark:ring-slate-700'
      }`}
    >
      {/* Colored accent bar */}
      <div
        className="h-1 shrink-0"
        style={{ background: column.color }}
        aria-hidden
      />

      {/* Header */}
      <div className={`group flex shrink-0 items-center gap-2 px-3 pt-2.5 pb-2 ${overWip ? 'bg-red-50/60 dark:bg-red-900/10' : ''}`}>
        <button
          className="shrink-0 cursor-grab text-slate-300 opacity-0 transition-opacity group-hover:opacity-100 hover:text-slate-500 active:cursor-grabbing dark:text-slate-500 dark:hover:text-slate-300"
          {...attributes}
          {...listeners}
          aria-label={`Drag column ${column.name}`}
        >
          <Icon name="GripVertical" size="sm" />
        </button>
        <span className="min-w-0 flex-1 truncate text-stat font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
          {column.name}
        </span>
        <span
          className={`shrink-0 rounded-full px-1.5 py-0.5 text-xs font-medium tabular-nums ${
            overWip
              ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
              : 'bg-slate-200/70 text-slate-600 dark:bg-slate-700 dark:text-slate-400'
          }`}
        >
          {tasks.length}
          {column.wipLimit != null && <span className="text-slate-400">/{column.wipLimit}</span>}
        </span>
        <button
          className="shrink-0 rounded p-1 text-slate-400 opacity-0 transition hover:bg-white hover:text-slate-700 group-hover:opacity-100 dark:hover:bg-slate-700 dark:hover:text-slate-200"
          aria-label="Column options"
          title="Column options"
        >
          <Icon name="MoreHorizontal" size="sm" />
        </button>
      </div>

      {/* Body */}
      <div
        ref={setDropRef}
        className={`flex-1 overflow-y-auto px-2 pb-2 pt-1 transition-colors ${
          isOver ? 'bg-brand-500/10 dark:bg-brand-400/15' : ''
        }`}
      >
        <SortableContext items={tasks.map((t) => t.uuid)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2">
            {tasks.map((t) => (
              <TaskCard
                key={t.uuid}
                task={t}
                projectKey={projectKey}
                projectUuid={projectUuid}
                onClick={() => onTaskClick(t)}
              />
            ))}
          </div>
        </SortableContext>
        {tasks.length === 0 && (
          <div
            className={`mx-1 mt-2 flex items-center justify-center rounded-md border border-dashed py-6 text-xs ${
              isOver
                ? 'border-brand-400 bg-brand-50 text-brand-700 dark:border-brand-300 dark:bg-brand-500/10 dark:text-brand-200'
                : 'border-slate-300 text-slate-400 dark:border-slate-700 dark:text-slate-500'
            }`}
          >
            {isOver ? 'Drop here' : 'No tasks'}
          </div>
        )}
      </div>

      {/* Footer: add-task button */}
      <button
        className="flex shrink-0 items-center justify-center gap-1 border-t border-slate-200/70 py-2 text-xs font-medium text-slate-500 transition-colors hover:bg-white hover:text-brand-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-brand-400"
        aria-label={`Add task to ${column.name}`}
      >
        <Icon name="Plus" size={13} />
        Add task
      </button>
    </div>
  );
}

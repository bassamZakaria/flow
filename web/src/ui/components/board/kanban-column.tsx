import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useDroppable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { BoardColumn, Task } from '@/core/types/domain';
import { TaskCard } from './task-card';

interface Props {
  column: BoardColumn;
  tasks: Task[];
  projectKey: string;
  onTaskClick: (task: Task) => void;
  isDragOverlay?: boolean;
}

export function KanbanColumn({ column, tasks, projectKey, onTaskClick }: Props) {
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

  return (
    <div ref={setSortableRef} style={style} data-cy="kanban-column" className="flex h-full w-72 shrink-0 flex-col">
      {(() => {
        const overWip = column.wipLimit != null && tasks.length > column.wipLimit;
        return (
          <div className={`group flex items-center justify-between rounded-t-md border border-b-0 px-3 py-2 transition-colors ${
            overWip
              ? 'border-red-200 bg-red-50 hover:bg-red-100 dark:border-red-900/50 dark:bg-red-900/20 dark:hover:bg-red-900/30'
              : 'border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-800/60'
          }`}>
            <div className="flex min-w-0 items-center gap-2">
              <button
                className="shrink-0 cursor-grab text-slate-300 opacity-0 transition-opacity group-hover:opacity-100 hover:text-slate-500 active:cursor-grabbing dark:text-slate-500 dark:hover:text-slate-300"
                {...attributes}
                {...listeners}
                aria-label={`Drag column ${column.name}`}
              >
                <GripVertical size={14} />
              </button>
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: column.color }}
              />
              <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">{column.name}</span>
              <span className="shrink-0 rounded bg-slate-200/80 px-1.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-400">{tasks.length}</span>
            </div>
            {column.wipLimit != null && (
              <span
                className={`shrink-0 text-xs font-medium ${overWip ? 'text-red-600 dark:text-red-400' : 'text-slate-400'}`}
                title={overWip ? `Over WIP limit (${column.wipLimit})` : `WIP limit ${column.wipLimit}`}
              >
                WIP {tasks.length}/{column.wipLimit}
              </span>
            )}
          </div>
        );
      })()}

      <div
        ref={setDropRef}
        className={`flex-1 overflow-y-auto rounded-b-md border border-slate-200 p-2 transition-colors dark:border-slate-700 ${isOver ? 'bg-brand-50 dark:bg-brand-500/10' : 'bg-white dark:bg-slate-900'}`}
      >
        <SortableContext items={tasks.map((t) => t.uuid)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2">
            {tasks.map((t) => (
              <TaskCard
                key={t.uuid}
                task={t}
                projectKey={projectKey}
                onClick={() => onTaskClick(t)}
              />
            ))}
            {tasks.length === 0 && (
              <div className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                No tasks
              </div>
            )}
          </div>
        </SortableContext>
      </div>
    </div>
  );
}

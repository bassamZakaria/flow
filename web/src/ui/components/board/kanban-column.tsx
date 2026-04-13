import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useDroppable } from '@dnd-kit/core';
import { BoardColumn, Task } from '@/core/types/domain';
import { TaskCard } from './task-card';

interface Props {
  column: BoardColumn;
  tasks: Task[];
  projectKey: string;
  onTaskClick: (task: Task) => void;
}

export function KanbanColumn({ column, tasks, projectKey, onTaskClick }: Props) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.uuid,
    data: { type: 'column', column },
  });

  return (
    <div className="flex h-full w-72 shrink-0 flex-col">
      <div className="flex items-center justify-between rounded-t-md border border-b-0 border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
        <div className="flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: column.color }}
          />
          <span className="text-sm font-medium text-slate-800 dark:text-slate-200">{column.name}</span>
          <span className="rounded bg-slate-200 px-1.5 text-xs text-slate-600 dark:bg-slate-700 dark:text-slate-400">{tasks.length}</span>
        </div>
        {column.wipLimit != null && (
          <span className="text-xs text-slate-400">WIP {column.wipLimit}</span>
        )}
      </div>

      <div
        ref={setNodeRef}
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
              <div className="rounded border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                No tasks
              </div>
            )}
          </div>
        </SortableContext>
      </div>
    </div>
  );
}

import { useMemo, useState, useCallback } from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  horizontalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import { Board, BoardColumn, Task } from '@/core/types/domain';
import { KanbanColumn } from './kanban-column';
import { TaskCard } from './task-card';
import { useMoveTask } from '@/core/hooks/use-tasks';
import { useReorderColumns } from '@/core/hooks/use-boards';

interface Props {
  board: Board;
  tasks: Task[];
  projectKey: string;
  projectUuid: string;
  onTaskClick: (task: Task) => void;
}

export function KanbanBoard({ board, tasks, projectKey, projectUuid, onTaskClick }: Props) {
  const moveTask = useMoveTask();
  const reorderColumns = useReorderColumns(board.uuid);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [activeColumn, setActiveColumn] = useState<BoardColumn | null>(null);

  const columns = useMemo(
    () => (board.columns ?? []).slice().sort((a, b) => a.position - b.position),
    [board.columns],
  );

  const tasksByColumn = useMemo(() => {
    const map = new Map<number, Task[]>();
    for (const col of columns) map.set(col.id, []);
    for (const t of tasks) {
      if (t.boardColumnId != null) {
        const arr = map.get(t.boardColumnId);
        if (arr) arr.push(t);
      }
    }
    for (const arr of map.values()) arr.sort((a, b) => a.position - b.position);
    return map;
  }, [columns, tasks]);

  function handleDragStart(e: DragStartEvent) {
    const data = e.active.data.current;
    if (data?.type === 'column') {
      setActiveColumn(data.column as BoardColumn);
      setActiveTask(null);
    } else {
      const task = tasks.find((t) => t.uuid === e.active.id);
      setActiveTask(task ?? null);
      setActiveColumn(null);
    }
  }

  const handleDragEnd = useCallback(
    (e: DragEndEvent) => {
      setActiveTask(null);
      setActiveColumn(null);
      if (!e.over) return;

      const activeId = e.active.id as string;
      const overId = e.over.id as string;
      const activeData = e.active.data.current;

      // Column reorder
      if (activeData?.type === 'column') {
        if (activeId === overId) return;
        const oldIdx = columns.findIndex((c) => c.uuid === activeId);
        const newIdx = columns.findIndex((c) => c.uuid === overId);
        if (oldIdx === -1 || newIdx === -1) return;
        const reordered = arrayMove(columns, oldIdx, newIdx);
        reorderColumns.mutate(reordered.map((c) => c.uuid));
        return;
      }

      // Task move
      const dragged = tasks.find((t) => t.uuid === activeId);
      if (!dragged) return;

      const targetColumn: BoardColumn | undefined =
        columns.find((c) => c.uuid === overId) ??
        columns.find((c) => c.id === tasks.find((t) => t.uuid === overId)?.boardColumnId);

      if (!targetColumn) return;

      const colTasks = tasksByColumn.get(targetColumn.id) ?? [];
      const overTaskIdx = colTasks.findIndex((t) => t.uuid === overId);

      let beforeUuid: string | undefined;
      let afterUuid: string | undefined;
      if (overTaskIdx >= 0) {
        beforeUuid = colTasks[overTaskIdx - 1]?.uuid;
        afterUuid = colTasks[overTaskIdx]?.uuid;
        if (beforeUuid === activeId) beforeUuid = undefined;
        if (afterUuid === activeId) afterUuid = undefined;
      }

      moveTask.mutate({
        uuid: dragged.uuid,
        boardColumnUuid: targetColumn.uuid,
        beforeUuid,
        afterUuid,
      });
    },
    [columns, tasks, tasksByColumn, moveTask, reorderColumns],
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={columns.map((c) => c.uuid)} strategy={horizontalListSortingStrategy}>
        <div data-cy="kanban-board" className="flex h-full gap-3 overflow-x-auto pb-4">
          {columns.map((col) => (
            <KanbanColumn
              key={col.uuid}
              column={col}
              tasks={tasksByColumn.get(col.id) ?? []}
              projectKey={projectKey}
              projectUuid={projectUuid}
              onTaskClick={onTaskClick}
              isDragOverlay={false}
            />
          ))}
        </div>
      </SortableContext>

      <DragOverlay>
        {activeTask && <TaskCard task={activeTask} projectKey={projectKey} projectUuid={projectUuid} />}
        {activeColumn && (
          <div className="w-72 rounded-md border-2 border-brand-400 bg-slate-50 p-3 opacity-90 shadow-xl dark:bg-slate-800">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: activeColumn.color }} />
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200">{activeColumn.name}</span>
            </div>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

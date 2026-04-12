import { useMemo, useState } from 'react';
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
import { Board, BoardColumn, Task } from '@/core/types/domain';
import { KanbanColumn } from './kanban-column';
import { TaskCard } from './task-card';
import { useMoveTask } from '@/core/hooks/use-tasks';

interface Props {
  board: Board;
  tasks: Task[];
  projectKey: string;
  onTaskClick: (task: Task) => void;
}

export function KanbanBoard({ board, tasks, projectKey, onTaskClick }: Props) {
  const moveTask = useMoveTask();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const [activeTask, setActiveTask] = useState<Task | null>(null);

  const columns = (board.columns ?? []).slice().sort((a, b) => a.position - b.position);
  const tasksByColumn = useMemo(() => {
    const map = new Map<number, Task[]>();
    for (const col of columns) map.set(col.id, []);
    for (const t of tasks) {
      if (t.boardColumnId != null) {
        const arr = map.get(t.boardColumnId);
        if (arr) arr.push(t);
      }
    }
    // Sort by position within column
    for (const arr of map.values()) arr.sort((a, b) => a.position - b.position);
    return map;
  }, [columns, tasks]);

  function handleDragStart(e: DragStartEvent) {
    const task = tasks.find((t) => t.uuid === e.active.id);
    setActiveTask(task ?? null);
  }

  function handleDragEnd(e: DragEndEvent) {
    setActiveTask(null);
    if (!e.over) return;

    const activeId = e.active.id as string;
    const overId = e.over.id as string;
    const dragged = tasks.find((t) => t.uuid === activeId);
    if (!dragged) return;

    // If dropped on a column directly
    const targetColumn: BoardColumn | undefined =
      columns.find((c) => c.uuid === overId) ??
      columns.find((c) => c.id === tasks.find((t) => t.uuid === overId)?.boardColumnId);

    if (!targetColumn) return;

    // Compute before/after from the over task's neighbors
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
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex h-full gap-3 overflow-x-auto pb-4">
        {columns.map((col) => (
          <KanbanColumn
            key={col.uuid}
            column={col}
            tasks={tasksByColumn.get(col.id) ?? []}
            projectKey={projectKey}
            onTaskClick={onTaskClick}
          />
        ))}
      </div>

      <DragOverlay>
        {activeTask && <TaskCard task={activeTask} projectKey={projectKey} />}
      </DragOverlay>
    </DndContext>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
} from '@dnd-kit/core';
import type { Task } from '@/core/types/domain';
import {
  type DropZone,
  computeDropZone,
  decodeGroupDroppableId,
  isGroupDroppableId,
} from './drop-zone';

export interface UseListDndOptions {
  tasks: Task[];
  onDropReorder: (draggedUuid: string, targetUuid: string, where: 'before' | 'after') => void;
  onDropNest: (draggedUuid: string, parentUuid: string) => void;
  onDropGroup?: (draggedUuid: string, groupValue: string) => void;
}

export interface ListDndState {
  activeUuid: string | null;
  activeTask: Task | null;
  overUuid: string | null;
  overZone: DropZone | null;
  overGroupValue: string | null;
}

const initialState: ListDndState = {
  activeUuid: null,
  activeTask: null,
  overUuid: null,
  overZone: null,
  overGroupValue: null,
};

export function useListDnd({ tasks, onDropReorder, onDropNest, onDropGroup }: UseListDndOptions) {
  const [state, setState] = useState<ListDndState>(initialState);
  const pointerYRef = useRef<number>(0);
  const taskIndex = useRef<Map<string, Task>>(new Map());

  // Keep uuid→task lookup fresh so onDragStart can resolve the active task
  // without adding `tasks` to the handler's deps (that would recreate handlers
  // every render and churn @dnd-kit's sensor bindings).
  taskIndex.current = new Map(tasks.map((t) => [t.uuid, t]));

  useEffect(() => {
    function handler(e: PointerEvent) {
      pointerYRef.current = e.clientY;
    }
    window.addEventListener('pointermove', handler, { passive: true });
    return () => window.removeEventListener('pointermove', handler);
  }, []);

  const onDragStart = useCallback((e: DragStartEvent) => {
    const uuid = String(e.active.id);
    const task = taskIndex.current.get(uuid) ?? null;
    setState({
      activeUuid: uuid,
      activeTask: task,
      overUuid: null,
      overZone: null,
      overGroupValue: null,
    });
    document.body.classList.add('list-dnd-grabbing');
  }, []);

  const onDragOver = useCallback((e: DragOverEvent) => {
    setState((prev) => {
      if (!prev.activeUuid) return prev;
      if (!e.over) {
        if (prev.overUuid === null && prev.overGroupValue === null) return prev;
        return { ...prev, overUuid: null, overZone: null, overGroupValue: null };
      }
      const overId = String(e.over.id);
      if (overId === prev.activeUuid) {
        return { ...prev, overUuid: null, overZone: null, overGroupValue: null };
      }
      if (isGroupDroppableId(overId)) {
        const value = decodeGroupDroppableId(overId);
        if (prev.overGroupValue === value && prev.overUuid === null) return prev;
        return { ...prev, overUuid: null, overZone: null, overGroupValue: value };
      }
      const rect = e.over.rect;
      const zone = computeDropZone(pointerYRef.current, rect);
      if (prev.overUuid === overId && prev.overZone === zone && prev.overGroupValue === null) {
        return prev;
      }
      return { ...prev, overUuid: overId, overZone: zone, overGroupValue: null };
    });
  }, []);

  const reset = useCallback(() => {
    document.body.classList.remove('list-dnd-grabbing');
    setState(initialState);
  }, []);

  const onDragEnd = useCallback(
    (e: DragEndEvent) => {
      const draggedUuid = String(e.active.id);
      if (!e.over) return reset();
      const overId = String(e.over.id);
      if (overId === draggedUuid) return reset();

      if (isGroupDroppableId(overId)) {
        onDropGroup?.(draggedUuid, decodeGroupDroppableId(overId));
        return reset();
      }

      const zone = computeDropZone(pointerYRef.current, e.over.rect);
      if (zone === 'nest') onDropNest(draggedUuid, overId);
      else onDropReorder(draggedUuid, overId, zone);
      reset();
    },
    [reset, onDropNest, onDropReorder, onDropGroup],
  );

  const onDragCancel = useCallback(() => {
    reset();
  }, [reset]);

  return { state, handlers: { onDragStart, onDragOver, onDragEnd, onDragCancel } };
}

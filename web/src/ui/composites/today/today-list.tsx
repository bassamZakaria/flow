import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import type { DragEndEvent } from '@dnd-kit/core';
import type { DailyPlanItemDto, DailyPlanItemStatus } from '@/core/types/daily-plan';
import { TodayRow } from './today-row';

export interface TodayListProps {
  items: DailyPlanItemDto[];
  onReorder: (orderedUuids: string[]) => void;
  onPlannedMinutesChange: (itemUuid: string, next: number) => void;
  onStartTimer: (item: DailyPlanItemDto) => void;
  onStopTimer: (item: DailyPlanItemDto) => void;
  onTogglePrivate: (item: DailyPlanItemDto) => void;
  onChangeStatus: (item: DailyPlanItemDto, next: DailyPlanItemStatus) => void;
  onRemove: (item: DailyPlanItemDto) => void;
}

export function TodayList({
  items,
  onReorder,
  onPlannedMinutesChange,
  onStartTimer,
  onStopTimer,
  onTogglePrivate,
  onChangeStatus,
  onRemove,
}: TodayListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = items.map((i) => i.uuid);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    onReorder(arrayMove(ids, from, to));
  };

  const moveBy = (item: DailyPlanItemDto, delta: -1 | 1) => {
    const idx = ids.indexOf(item.uuid);
    if (idx < 0) return;
    const next = idx + delta;
    if (next < 0 || next >= ids.length) return;
    onReorder(arrayMove(ids, idx, next));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul className="flex flex-col gap-2" aria-label="Today's plan">
          {items.map((item, idx) => (
            <TodayRow
              key={item.uuid}
              item={item}
              isFirst={idx === 0}
              isLast={idx === items.length - 1}
              onPlannedMinutesChange={(n) => onPlannedMinutesChange(item.uuid, n)}
              onStartTimer={() => onStartTimer(item)}
              onStopTimer={() => onStopTimer(item)}
              onTogglePrivate={() => onTogglePrivate(item)}
              onChangeStatus={(next) => onChangeStatus(item, next)}
              onMoveUp={() => moveBy(item, -1)}
              onMoveDown={() => moveBy(item, 1)}
              onRemove={() => onRemove(item)}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

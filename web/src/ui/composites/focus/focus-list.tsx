import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useDroppable } from '@dnd-kit/core';
import clsx from 'clsx';
import type { DailyPlanItemDto, DailyPlanItemStatus } from '@/core/types/daily-plan';
import { FocusRow } from './focus-row';

export const FOCUS_LIST_DROPPABLE_ID = 'focus-list';

export interface FocusListProps {
  items: DailyPlanItemDto[];
  onPlannedMinutesChange: (itemUuid: string, next: number) => void;
  onStartTimer: (item: DailyPlanItemDto) => void;
  onStopTimer: (item: DailyPlanItemDto) => void;
  onTogglePrivate: (item: DailyPlanItemDto) => void;
  onChangeStatus: (item: DailyPlanItemDto, next: DailyPlanItemStatus) => void;
  onMoveBy: (item: DailyPlanItemDto, delta: -1 | 1) => void;
  onRemove: (item: DailyPlanItemDto) => void;
}

export function FocusList({
  items,
  onPlannedMinutesChange,
  onStartTimer,
  onStopTimer,
  onTogglePrivate,
  onChangeStatus,
  onMoveBy,
  onRemove,
}: FocusListProps) {
  const ids = items.map((i) => i.uuid);
  const { setNodeRef, isOver } = useDroppable({ id: FOCUS_LIST_DROPPABLE_ID });

  return (
    <div
      ref={setNodeRef}
      className={clsx(
        'rounded-md p-1 transition-colors',
        isOver &&
          'bg-brand-500/5 outline outline-2 outline-dashed outline-brand-300/60 dark:outline-brand-500/40',
      )}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul className="flex flex-col gap-2" aria-label="Focus plan">
          {items.map((item, idx) => (
            <FocusRow
              key={item.uuid}
              item={item}
              isFirst={idx === 0}
              isLast={idx === items.length - 1}
              onPlannedMinutesChange={(n) => onPlannedMinutesChange(item.uuid, n)}
              onStartTimer={() => onStartTimer(item)}
              onStopTimer={() => onStopTimer(item)}
              onTogglePrivate={() => onTogglePrivate(item)}
              onChangeStatus={(next) => onChangeStatus(item, next)}
              onMoveUp={() => onMoveBy(item, -1)}
              onMoveDown={() => onMoveBy(item, 1)}
              onRemove={() => onRemove(item)}
            />
          ))}
        </ul>
      </SortableContext>
    </div>
  );
}

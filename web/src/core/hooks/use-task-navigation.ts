import { useCallback, useMemo } from 'react';
import { Task } from '@/core/types/domain';

/**
 * Given the current ordered list of visible tasks and an open task uuid,
 * returns helpers to step to the previous / next task. `null` is returned when
 * navigation is at the start or end of the list.
 */
export function useTaskNavigation(tasks: Task[], openUuid: string | null | undefined) {
  const orderedUuids = useMemo(() => tasks.map((t) => t.uuid), [tasks]);
  const currentIndex = openUuid ? orderedUuids.indexOf(openUuid) : -1;

  const prevUuid = currentIndex > 0 ? orderedUuids[currentIndex - 1] : null;
  const nextUuid =
    currentIndex >= 0 && currentIndex < orderedUuids.length - 1
      ? orderedUuids[currentIndex + 1]
      : null;

  const navigate = useCallback(
    (direction: 'prev' | 'next'): string | null => {
      if (currentIndex < 0) return null;
      const target = direction === 'prev' ? currentIndex - 1 : currentIndex + 1;
      if (target < 0 || target >= orderedUuids.length) return null;
      return orderedUuids[target];
    },
    [currentIndex, orderedUuids],
  );

  return { prevUuid, nextUuid, navigate, currentIndex, total: orderedUuids.length };
}

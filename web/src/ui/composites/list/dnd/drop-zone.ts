export type DropZone = 'before' | 'nest' | 'after';

/**
 * Resolve the drop zone for a hovered row given the pointer Y and the row rect.
 * Top 30% → before, bottom 30% → after, middle 40% → nest.
 */
export function computeDropZone(
  pointerY: number,
  rect: { top: number; height: number },
): DropZone {
  const y = pointerY - rect.top;
  const h = rect.height;
  if (h <= 0) return 'nest';
  if (y < h * 0.3) return 'before';
  if (y > h * 0.7) return 'after';
  return 'nest';
}

/**
 * Encode/decode helpers for group-header droppable ids so they don't collide
 * with task uuids in the same DndContext.
 */
export const GROUP_PREFIX = 'group:';
export function groupDroppableId(value: string): string {
  return `${GROUP_PREFIX}${value}`;
}
export function isGroupDroppableId(id: string): boolean {
  return id.startsWith(GROUP_PREFIX);
}
export function decodeGroupDroppableId(id: string): string {
  return id.slice(GROUP_PREFIX.length);
}

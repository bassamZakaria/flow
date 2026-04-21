/**
 * Fractional indexing helpers for kanban position.
 * See docs/architecture.md §11.
 */

export const POSITION_STEP = 1000;
export const REBALANCE_THRESHOLD = 0.0001;

export function computeNewPosition(
  before: number | undefined,
  after: number | undefined,
): number {
  if (before === undefined && after === undefined) return POSITION_STEP;
  if (before === undefined) return (after as number) - POSITION_STEP;
  if (after === undefined) return before + POSITION_STEP;
  return (before + after) / 2;
}

/**
 * Returns true if two adjacent positions are too close and a column rebalance
 * should be triggered.
 */
export function needsRebalance(before: number, after: number): boolean {
  return Math.abs(after - before) < REBALANCE_THRESHOLD;
}

/**
 * Produce a sequence of positions for a rebalance operation — one per task
 * in the order given, starting at POSITION_STEP and stepping by POSITION_STEP.
 */
export function rebalanceSequence(count: number): number[] {
  return Array.from({ length: count }, (_, i) => (i + 1) * POSITION_STEP);
}

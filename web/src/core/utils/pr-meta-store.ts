/**
 * Client-side metadata for each pull request shown in the dashboard.
 *
 * GitHub doesn't expose any "priority" or per-user ordering hooks for PRs, so
 * the feature lives entirely on the client. We key entries by a stable
 * `${repo}#${number}` string so the value survives across sessions and follows
 * a PR around even after group/sort changes.
 */

const STORAGE_KEY = 'flow:pr-dashboard:meta';

export type PrPriority = 'urgent' | 'high' | 'medium' | 'low' | 'none';

export const PR_PRIORITY_ORDER: Record<PrPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
  none: 4,
};

export interface PrMeta {
  priority: PrPriority;
  /** Lower numbers come first within a group. Floating-point spacing
   *  keeps inserts cheap (no full re-numbering on each drag). */
  manualOrder?: number;
}

export type PrMetaMap = Record<string, PrMeta>;

const DEFAULT_META: PrMeta = { priority: 'none' };

export function prKey(repo: string, number: number): string {
  return `${repo}#${number}`;
}

export function loadPrMeta(): PrMetaMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: PrMetaMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!value || typeof value !== 'object') continue;
      const v = value as Partial<PrMeta>;
      const priority: PrPriority =
        v.priority && v.priority in PR_PRIORITY_ORDER ? (v.priority as PrPriority) : 'none';
      const manualOrder = typeof v.manualOrder === 'number' ? v.manualOrder : undefined;
      out[key] = { priority, manualOrder };
    }
    return out;
  } catch {
    return {};
  }
}

export function savePrMeta(meta: PrMetaMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Storage full / quota — silently drop. The feature is non-critical.
  }
}

export function getMetaFor(meta: PrMetaMap, repo: string, number: number): PrMeta {
  return meta[prKey(repo, number)] ?? DEFAULT_META;
}

export function setPriorityFor(
  meta: PrMetaMap,
  repo: string,
  number: number,
  priority: PrPriority,
): PrMetaMap {
  const key = prKey(repo, number);
  const existing = meta[key] ?? DEFAULT_META;
  if (priority === 'none' && existing.manualOrder == null) {
    const { [key]: _drop, ...rest } = meta;
    return rest;
  }
  return { ...meta, [key]: { ...existing, priority } };
}

/**
 * Reorder a PR within an ordered list. Computes a new `manualOrder` value
 * using the midpoint between neighbours so other entries stay untouched.
 * Returns the updated meta map.
 *
 * `targetIndex` is the position in the visible (already-sorted) list where the
 * PR should land AFTER the move. The list passed in must NOT include the
 * dragged PR — pass the post-removal array.
 */
export function reorderPr(
  meta: PrMetaMap,
  draggedRepo: string,
  draggedNumber: number,
  neighbours: Array<{ repo: string; number: number; manualOrder?: number }>,
  targetIndex: number,
): PrMetaMap {
  const key = prKey(draggedRepo, draggedNumber);
  // Resolve effective manual orders so neighbours without an explicit order
  // still produce deterministic insertion points.
  const resolved = neighbours.map((n, i) => n.manualOrder ?? i * 1024);
  const before = targetIndex > 0 ? resolved[targetIndex - 1] : undefined;
  const after = targetIndex < resolved.length ? resolved[targetIndex] : undefined;
  let next: number;
  if (before == null && after == null) next = 1024;
  else if (before == null && after != null) next = after - 1024;
  else if (before != null && after == null) next = before + 1024;
  else next = ((before as number) + (after as number)) / 2;
  return {
    ...meta,
    [key]: { ...(meta[key] ?? DEFAULT_META), manualOrder: next },
  };
}

export function clearMetaFor(meta: PrMetaMap, repo: string, number: number): PrMetaMap {
  const key = prKey(repo, number);
  if (!meta[key]) return meta;
  const { [key]: _drop, ...rest } = meta;
  return rest;
}

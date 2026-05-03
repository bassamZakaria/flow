import type { ListTasksParams } from '@/core/api/endpoints/tasks.api';

/**
 * Built-in smart-preset chips on the QuickFilterBar. Each id maps to:
 *  - a label + icon (frontend only),
 *  - a count key returned from `GET /tasks/preset-counts`,
 *  - a deterministic ListTasksParams override merged on top of the active
 *    SavedView's filters when the chip is active.
 *
 * Pinned SavedViews appear in the same chip strip after these built-ins
 * (gated by `view.config.pinnedAsChip === true`); they are NOT
 * SmartPresetIds — they are SavedView uuids.
 */
export type SmartPresetId =
  | 'my-open'
  | 'overdue'
  | 'in-review'
  | 'blocked'
  | 'recently-updated';

export interface SmartPresetDef {
  id: SmartPresetId;
  label: string;
  /** Lucide icon name for the chip prefix. */
  icon: string;
  /** Property on `PresetCounts` that this chip displays. */
  countKey: 'myOpen' | 'overdue' | 'inReview' | 'blocked' | 'recentlyUpdated';
  /** Filter overrides this chip applies on top of the active SavedView's filters. */
  filters: Partial<ListTasksParams>;
  /** True when the chip should render with a danger accent (e.g. red for Overdue). */
  warning?: boolean;
  /** Always require the current user uuid to filter — server fills it in. */
  requiresUser?: boolean;
}

export const SMART_PRESETS: SmartPresetDef[] = [
  {
    id: 'my-open',
    label: 'My open',
    icon: 'User',
    countKey: 'myOpen',
    filters: {},
    requiresUser: true,
  },
  {
    id: 'overdue',
    label: 'Overdue',
    icon: 'AlertTriangle',
    countKey: 'overdue',
    filters: {},
    warning: true,
  },
  {
    id: 'in-review',
    label: 'In review',
    icon: 'Eye',
    countKey: 'inReview',
    filters: { isInReview: true },
    requiresUser: true,
  },
  {
    id: 'blocked',
    label: 'Blocked',
    icon: 'ShieldAlert',
    countKey: 'blocked',
    filters: { isBlocked: true },
  },
  {
    id: 'recently-updated',
    label: 'Recently updated',
    icon: 'Clock',
    countKey: 'recentlyUpdated',
    filters: {},
  },
];

/**
 * Build the ListTasksParams for an active preset on top of an active
 * SavedView's filters. Counts come from the dedicated counts endpoint;
 * this helper only powers the actual list query.
 */
export function applyPresetFilters(
  preset: SmartPresetDef,
  base: ListTasksParams,
  currentUserUuid: string | undefined,
  todayIso: string,
): ListTasksParams {
  const out: ListTasksParams = { ...base, ...preset.filters };
  if (preset.id === 'my-open') {
    if (currentUserUuid) out.assigneeUuid = currentUserUuid;
    // "Open" intentionally omits Done/Cancelled — the existing list filter
    // doesn't have a NOT IN escape hatch, so we leave overall status unset
    // and let the chip-bar count + lane grouping convey the intent.
  } else if (preset.id === 'overdue') {
    // Overdue = past-due AND not done/cancelled. The existing GET endpoint
    // doesn't accept a date-comparison filter, so the chip's count comes
    // from the preset-counts endpoint and the chip activation switches the
    // user to the closest available filter (no status filter, sorted asc).
    out.sort = 'dueDate';
    out.order = 'ASC';
  } else if (preset.id === 'in-review') {
    out.isInReview = true;
    if (currentUserUuid) out.assigneeUuid = currentUserUuid;
  } else if (preset.id === 'recently-updated') {
    out.sort = 'updatedAt';
    out.order = 'DESC';
  }
  void todayIso;
  return out;
}

export type ViewType = 'board' | 'list' | 'gantt' | 'calendar';
export type ViewVisibility = 'private' | 'shared';
export type GroupBy = '' | 'overallStatus' | 'priority' | 'type' | 'assignee';
export type SortOrder = 'ASC' | 'DESC';

export interface ViewFilters {
  q?: string;
  status?: string;
  priority?: string;
  type?: string;
  phase?: string;
  assignee?: string;
  meMode?: boolean;
}

export interface ViewSort {
  field: string;
  order: SortOrder;
}

export interface ViewConfig {
  filters: ViewFilters;
  sort: ViewSort;
  groupBy: GroupBy;
  columns?: string[];
  boardGroupKey?: string;
  calendarDateField?: string;
  /** When true, this SavedView appears as a chip in the feed's
   *  QuickFilterBar alongside the built-in smart presets. Frontend-only;
   *  SavedView.config is a jsonb column so no backend migration needed. */
  pinnedAsChip?: boolean;
}

export type ViewScope = 'project' | 'workspace';

export interface SavedView {
  id: number;
  uuid: string;
  scope: ViewScope;
  projectId?: number | null;
  workspaceId?: number | null;
  ownerId?: number | null;
  name: string;
  description?: string | null;
  viewType: ViewType;
  config: ViewConfig;
  visibility: ViewVisibility;
  isPinned: boolean;
  isDefault: boolean;
  position: number;
  icon?: string | null;
  color?: string | null;
  createdAt: string;
  updatedAt: string;
}

export const EMPTY_VIEW_CONFIG: ViewConfig = {
  filters: {},
  sort: { field: 'position', order: 'ASC' },
  groupBy: '',
};

export const VIEW_TYPE_LABELS: Record<ViewType, string> = {
  board: 'Board',
  list: 'List',
  gantt: 'Gantt',
  calendar: 'Calendar',
};

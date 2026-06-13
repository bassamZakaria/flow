import type { TaskOverallStatus } from './domain';

export interface ClickupIntegrationStatus {
  connected: boolean;
  clickupTeamName?: string;
  lastSyncAt?: string | null;
  authError?: boolean;
}

export interface ClickupHierarchyList {
  id: string;
  name: string;
}

export interface ClickupHierarchyFolder {
  id: string;
  name: string;
  lists: ClickupHierarchyList[];
}

export interface ClickupHierarchySpace {
  id: string;
  name: string;
  folders: ClickupHierarchyFolder[];
  lists: ClickupHierarchyList[];
}

export interface ClickupListMapping {
  uuid: string;
  clickupListId: string;
  clickupListName: string;
  projectUuid: string;
  projectName: string;
  statusOverrides: Record<string, string>;
}

export interface ClickupMappingStatus {
  name: string;
  type: string;
  effective: TaskOverallStatus;
  overridden: boolean;
}

export interface ClickupSyncRunStats {
  created: number;
  updated: number;
  skipped: number;
  conflicts: number;
  cancelled: number;
  comments: number;
  timeEntries: number;
  usersProvisioned: number;
  unmatchedAssignees: number;
  errors: Array<{ clickupTaskId?: string; message: string }>;
}

export type ClickupSyncRunStatus = 'RUNNING' | 'COMPLETED' | 'FAILED';

export interface ClickupSyncRun {
  uuid: string;
  status: ClickupSyncRunStatus;
  startedAt: string;
  finishedAt: string | null;
  stats: ClickupSyncRunStats | null;
  error: string | null;
}

export interface ClickupFieldDiff {
  field: string;
  flowValue: unknown;
  clickupValue: unknown;
}

export interface ClickupSyncConflict {
  uuid: string;
  taskUuid: string;
  taskTitle: string;
  fieldDiffs: ClickupFieldDiff[];
  resolution: string;
  createdAt: string;
}

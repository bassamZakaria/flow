// Shape of a simplified ClickUp JSON export FlowPilot can ingest.
// Real ClickUp exports can be transformed into this shape by a thin adapter.
// All IDs are strings as they come from ClickUp.

export interface ClickUpImportUser {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  avatarUrl?: string;
}

export interface ClickUpImportWorkspace {
  id: string;
  name: string;
  description?: string;
  color?: string;
  ownerId?: string;
}

export interface ClickUpImportProject {
  id: string;
  workspaceId: string;
  name: string;
  description?: string;
  key?: string;
  color?: string;
}

export interface ClickUpImportLabel {
  id: string;
  workspaceId: string;
  name: string;
  color?: string;
}

export interface ClickUpImportTask {
  id: string;
  projectId: string;
  parentId?: string;
  title: string;
  description?: string;
  type?: 'TASK' | 'BUG' | 'EPIC';
  priority?: 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';
  status?: string;
  creatorId?: string;
  dueDate?: string;
  startDate?: string;
  labelIds?: string[];
}

export interface ClickUpImportComment {
  id: string;
  taskId: string;
  authorId?: string;
  content: string;
  createdAt?: string;
}

export interface ClickUpImportTimeEntry {
  id: string;
  taskId: string;
  userId: string;
  description?: string;
  startTime: string;
  endTime?: string;
  durationMinutes?: number;
}

export interface ClickUpImportPayload {
  users?: ClickUpImportUser[];
  workspaces?: ClickUpImportWorkspace[];
  projects?: ClickUpImportProject[];
  labels?: ClickUpImportLabel[];
  tasks?: ClickUpImportTask[];
  comments?: ClickUpImportComment[];
  timeEntries?: ClickUpImportTimeEntry[];
}

export interface ImportCounts {
  users: { created: number; updated: number };
  workspaces: { created: number; updated: number };
  projects: { created: number; updated: number };
  labels: { created: number; updated: number };
  tasks: { created: number; updated: number };
  comments: { created: number; updated: number };
  timeEntries: { created: number; updated: number };
}

export interface ImportResult {
  counts: ImportCounts;
  errors: Array<{ entity: string; id?: string; message: string }>;
}

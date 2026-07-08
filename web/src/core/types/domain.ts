// Mirror of backend enums. Keep in sync with api/src/common/enums/domain.enums.ts.

export enum TaskType {
  Epic = 'EPIC',
  Task = 'TASK',
  Bug = 'BUG',
}

export enum TaskPriority {
  Urgent = 'URGENT',
  High = 'HIGH',
  Medium = 'MEDIUM',
  Low = 'LOW',
  None = 'NONE',
}

export enum TaskOverallStatus {
  Todo = 'TODO',
  Active = 'ACTIVE',
  Done = 'DONE',
  Cancelled = 'CANCELLED',
}

export enum LifecycleStepStatus {
  Todo = 'TODO',
  Active = 'ACTIVE',
  Done = 'DONE',
  Skipped = 'SKIPPED',
}

export type PhaseStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED';

export enum SquadRole {
  Lead = 'LEAD',
  Member = 'MEMBER',
}

// -----------------------------------------------------------------------------
// Entity shapes (just enough to drive the UI — not every backend field)
// -----------------------------------------------------------------------------

export interface User {
  id: number;
  uuid: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string | null;
  isActive: boolean;
  invitedAt?: string | null;
  githubLogin?: string | null;
}

export interface Workspace {
  id: number;
  uuid: string;
  name: string;
  slug: string;
  color: string;
  ownerId: number;
}

export enum WorkspaceRole {
  Owner = 'OWNER',
  Admin = 'ADMIN',
  Member = 'MEMBER',
  Viewer = 'VIEWER',
}

export interface WorkspaceMember {
  id: number;
  uuid: string;
  workspaceId: number;
  userId: number;
  user: User;
  role: WorkspaceRole;
}

export interface Space {
  id: number;
  uuid: string;
  workspaceId: number;
  name: string;
  description?: string | null;
  color: string;
  icon?: string | null;
  position: number;
}

export interface Folder {
  id: number;
  uuid: string;
  spaceId: number;
  name: string;
  description?: string | null;
  position: number;
}

export interface Project {
  id: number;
  uuid: string;
  name: string;
  key: string;
  color: string;
  workspaceId: number;
  defaultBoardId?: number | null;
  spaceId: number;
  folderId?: number | null;
  deletedAt?: string | null;
}

export interface BoardColumn {
  id: number;
  uuid: string;
  name: string;
  color: string;
  position: number;
  wipLimit?: number | null;
  boardId: number;
}

export interface Board {
  id: number;
  uuid: string;
  name: string;
  isDefault: boolean;
  columns?: BoardColumn[];
}

export interface ProjectList {
  id: number;
  uuid: string;
  projectId: number;
  name: string;
  description?: string | null;
  position: number;
  color: string;
}

export interface TaskLifecycleStep {
  id: number;
  uuid: string;
  taskId: number;
  workflowStepUuid: string;
  workflowStepName: string;
  attemptNumber: number;
  status: LifecycleStepStatus;
  position: number;
  /** Numeric user ids serialized as strings (mirrors Task.allAssigneeIds). */
  assigneeIds?: string[] | null;
  /** Resolved User objects for `assigneeIds`, attached server-side. */
  assignees?: User[];
  estimatedMinutes?: number | null;
  timeSpentMinutes: number;
  enteredAt?: string | null;
  completedAt?: string | null;
}

export interface PhaseAttempt {
  id: number;
  uuid: string;
  taskId: number;
  phaseUuid: string;
  attemptNumber: number;
  startedAt: string;
  completedAt?: string | null;
  totalTimeMinutes: number;
  bouncedFromStepUuid?: string | null;
  bouncedReason?: string | null;
}

export interface PreviousAttempt {
  attemptNumber: number;
  startedAt: string;
  completedAt: string | null;
  totalTimeMinutes: number;
  bouncedFromStepUuid: string | null;
  bouncedReason: string | null;
  steps: TaskLifecycleStep[];
}

export interface GroupedPhase {
  phaseUuid: string;
  phaseName: string;
  phaseColor: string;
  currentAttempt: number;
  status: PhaseStatus;
  totalTimeMinutes: number;
  steps: TaskLifecycleStep[];
  previousAttempts?: PreviousAttempt[];
}

export interface GroupedLifecycle {
  currentPhase: string | null;
  currentStepUuid: string | null;
  currentPhaseUuid: string | null;
  currentDevAttempt: number;
  cycleCount: number;
  phases: GroupedPhase[];
}

export interface TaskStatusLog {
  id: number;
  uuid: string;
  taskId: number;
  fromStepUuid?: string | null;
  toStepUuid: string;
  durationMinutes?: number | null;
  actorId?: number | null;
  actor?: User | null;
  changedAt: string;
}

export interface Task {
  id: number;
  uuid: string;
  projectId: number;
  boardColumnId?: number | null;
  boardColumn?: BoardColumn | null;
  projectListId?: number | null;
  parentTaskId?: number | null;
  parentTask?: Task | null;
  taskNumber: number;
  title: string;
  description?: string | null;
  type: TaskType;
  overallStatus: TaskOverallStatus;
  workflowVersionUuid?: string | null;
  currentStepUuid?: string | null;
  currentPhaseUuid?: string | null;
  currentLifecycleStep?: {
    workflowStepId: number;
    stepUuid: string;
    stepName: string;
    phaseName: string;
  } | null;
  currentDevAttempt: number;
  priority: TaskPriority;
  assigneeId?: number | null;
  assignee?: User | null;
  assignees?: User[];
  allAssigneeIds?: string[] | null;
  estimatedTotalMinutes: number;
  actualTotalMinutes?: number;
  userActualMinutes?: number;
  // Read-only fields imported from an external source (e.g. ClickUp custom fields).
  externalCustomFields?: Array<{ name: string; value: string }> | null;
  position: number;
  dueDate?: string | null;
  originalDueDate?: string | null;
  startDate?: string | null;
  originalStartDate?: string | null;
  subtasks?: Task[];
  subtaskCount?: number;
  recurrence?: string | null;
  deployedVersion?: string | null;
  deployedAt?: string | null;
  externalId?: string | null;
  externalSource?: string | null;
}

export function externalTaskUrl(task: Pick<Task, 'externalId' | 'externalSource'>): string | null {
  if (!task.externalId || !task.externalSource) return null;
  if (task.externalSource === 'clickup') {
    const id = task.externalId.replace(/^cu-/, '');
    return `https://app.clickup.com/t/${id}`;
  }
  return null;
}

export interface TaskRecurrence {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  interval: number;
}

export function parseRecurrence(raw: string | null | undefined): TaskRecurrence | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<TaskRecurrence>;
    if (
      parsed &&
      (parsed.freq === 'DAILY' || parsed.freq === 'WEEKLY' || parsed.freq === 'MONTHLY') &&
      typeof parsed.interval === 'number' &&
      parsed.interval >= 1
    ) {
      return { freq: parsed.freq, interval: parsed.interval };
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function formatRecurrence(rec: TaskRecurrence | null): string {
  if (!rec) return '';
  const { freq, interval } = rec;
  if (interval === 1) {
    return freq === 'DAILY' ? 'Daily' : freq === 'WEEKLY' ? 'Weekly' : 'Monthly';
  }
  const unit = freq === 'DAILY' ? 'days' : freq === 'WEEKLY' ? 'weeks' : 'months';
  return `Every ${interval} ${unit}`;
}


export interface MatchedAuthor {
  uuid: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
}

export interface TaskPullRequest {
  id: number;
  uuid: string;
  taskId: number;
  url: string;
  title?: string | null;
  number: number;
  repo: string;
  status: 'OPEN' | 'MERGED' | 'CLOSED';
  author?: string | null;
  mergedAt?: string | null;
  authorMember?: MatchedAuthor | null;
}

export type TaskRelationshipKind = 'RELATES_TO' | 'DUPLICATES';

export interface TaskRelationship {
  uuid: string;
  kind: TaskRelationshipKind;
  label: string | null;
  task: Task;
}

export interface ChecklistItem {
  id: number;
  uuid: string;
  checklistId: number;
  name: string;
  resolved: boolean;
  assigneeId?: number | null;
  assignee?: User | null;
  position: number;
}

export interface TaskChecklist {
  id: number;
  uuid: string;
  taskId: number;
  name: string;
  position: number;
  items: ChecklistItem[];
}

export interface TaskComment {
  id: number;
  uuid: string;
  taskId: number;
  content: string;
  authorId: number | null;
  author?: User | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskAttachment {
  id: number;
  uuid: string;
  taskId: number;
  uploadedById?: number | null;
  uploadedBy?: User | null;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  createdAt: string;
  updatedAt?: string;
}

export interface TaskDependency {
  id: number;
  uuid: string;
  predecessorTaskId: number;
  successorTaskId: number;
  predecessorTask?: Task;
  successorTask?: Task;
  type: 'FINISH_TO_START' | 'START_TO_START' | 'FINISH_TO_FINISH' | 'START_TO_FINISH';
  lagMinutes: number;
}

export interface TimeEntry {
  id: number;
  uuid: string;
  taskId: number;
  task?: Task;
  lifecycleStepKey?: string | null;
  category?: string | null;
  userId: number;
  description?: string | null;
  startTime: string;
  endTime?: string | null;
  durationMinutes?: number | null;
  isManual: boolean;
}

export interface Squad {
  id: number;
  uuid: string;
  name: string;
  description?: string | null;
  color: string;
  workspaceId: number;
  parentId?: number | null;
  parent?: Squad | null;
}

export interface SquadTreeNode extends Squad {
  memberCount: number;
}

export interface SquadMember {
  id: number;
  uuid: string;
  squadId: number;
  userId: number;
  role: SquadRole;
  capacityPercent: number;
  user: User;
}

export interface UserSquadLink {
  squad: Squad;
  role: SquadRole;
  capacityPercent: number;
}

// -----------------------------------------------------------------------------
// HR
// -----------------------------------------------------------------------------

export enum VacationType {
  Vacation = 'VACATION',
  Sick = 'SICK',
  Personal = 'PERSONAL',
  Unpaid = 'UNPAID',
}

export enum VacationStatus {
  Pending = 'PENDING',
  Approved = 'APPROVED',
  Rejected = 'REJECTED',
  Cancelled = 'CANCELLED',
}

export enum GoogleSyncStatus {
  None = 'NONE',
  Pending = 'PENDING',
  Synced = 'SYNCED',
  Failed = 'FAILED',
}

export interface VacationRequest {
  id: number;
  uuid: string;
  requesterId: number;
  requester?: User;
  type: VacationType;
  status: VacationStatus;
  startDate: string;
  endDate: string;
  reason?: string | null;
  decidedById?: number | null;
  decidedBy?: User | null;
  decidedAt?: string | null;
  decisionNote?: string | null;
  googleSyncStatus: GoogleSyncStatus;
  googleEventId?: string | null;
  googleSyncError?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface DemoSessionTaskItem {
  uuid: string;
  taskUuid: string;
  taskTitle: string;
  durationMinutes: number;
  taskNote: string | null;
  timeEntryUuid: string | null;
  taskCommentUuid: string | null;
}

export interface DemoSessionSummary {
  uuid: string;
  projectUuid: string;
  projectName: string;
  title: string;
  heldAt: string;
  totalDurationMinutes: number;
  taskCount: number;
  concludedByUuid: string | null;
  concludedByName: string | null;
  concludedAt: string;
}

export interface DemoSessionDetail extends DemoSessionSummary {
  sessionNote: string | null;
  tasks: DemoSessionTaskItem[];
}

export interface ConcludeDemoTaskInput {
  taskUuid: string;
  durationMinutes?: number;
  note?: string | null;
}

export interface ConcludeDemoInput {
  projectUuid: string;
  title: string;
  heldAt?: string;
  totalDurationMinutes: number;
  sessionNote?: string | null;
  concludedByUuid: string;
  tasks: ConcludeDemoTaskInput[];
}

export * from './view';

export * from './clickup-sync';

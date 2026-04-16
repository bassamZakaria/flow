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

export enum PhaseType {
  Design = 'DESIGN',
  Development = 'DEVELOPMENT',
}

export enum DesignStatus {
  Idle = 'IDLE',
  ResearchAndIdeation = 'RESEARCH_AND_IDEATION',
  PendingDesign = 'PENDING_DESIGN',
  Design = 'DESIGN',
  PendingDesignReview = 'PENDING_DESIGN_REVIEW',
  DesignReview = 'DESIGN_REVIEW',
  PendingDesignCommentFixes = 'PENDING_DESIGN_COMMENT_FIXES',
  FixDesignComments = 'FIX_DESIGN_COMMENTS',
  Completed = 'COMPLETED',
}

export enum DevStatus {
  Idle = 'IDLE',
  PendingDevelopment = 'PENDING_DEVELOPMENT',
  Development = 'DEVELOPMENT',
  PendingPrReviewAndTest = 'PENDING_PR_REVIEW_AND_TEST',
  PrReviewAndTest = 'PR_REVIEW_AND_TEST',
  PendingPrCommentFixes = 'PENDING_PR_COMMENT_FIXES',
  FixPrComments = 'FIX_PR_COMMENTS',
  Completed = 'COMPLETED',
}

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
  spaceId?: number | null;
  folderId?: number | null;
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

export interface Label {
  id: number;
  uuid: string;
  name: string;
  color: string;
  workspaceId: number;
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

export enum TaskDoneStatus {
  PendingDeployment = 'PENDING_DEPLOYMENT',
  PendingDemo = 'PENDING_DEMO',
  PendingDocumentation = 'PENDING_DOCUMENTATION',
  Completed = 'COMPLETED',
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
  doneStatus?: TaskDoneStatus | null;
  priority: TaskPriority;
  assigneeId?: number | null;
  assignee?: User | null;
  assignees?: User[];
  estimatedTotalMinutes: number;
  position: number;
  dueDate?: string | null;
  originalDueDate?: string | null;
  startDate?: string | null;
  originalStartDate?: string | null;
  labels?: Label[];
  subtasks?: Task[];
  subtaskCount?: number;
}

export interface PhaseStep {
  id: number;
  uuid: string;
  taskPhaseId: number;
  stepKey: string;
  assigneeId?: number | null;
  assignee?: User | null;
  estimatedMinutes?: number | null;
  actualMinutes?: number | null;
  position: number;
  state: 'done' | 'active' | 'upcoming';
}

export interface TaskPhase {
  id: number;
  uuid: string;
  taskId: number;
  phaseType: PhaseType;
  status: string;
  estimatedTotalMinutes: number;
  startedAt?: string | null;
  completedAt?: string | null;
  steps: PhaseStep[];
  reviewRounds?: ReviewRound[];
}

export interface ReviewRound {
  id: number;
  uuid: string;
  taskPhaseId: number;
  roundNumber: number;
  status: 'PENDING' | 'IN_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED';
  reviewerId?: number | null;
  feedback?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
}

export interface TaskRelationship {
  uuid: string;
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
  taskPhaseId?: number | null;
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
}

export interface SquadMember {
  id: number;
  uuid: string;
  squadId: number;
  userId: number;
  role: SquadRole;
  user: User;
}

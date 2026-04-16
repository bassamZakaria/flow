// -----------------------------------------------------------------------------
// Domain enums — single source of truth for all status values in the system.
// Mirrors §3 "Key Enums" in ARCHITECTURE.md.
// -----------------------------------------------------------------------------

// ------------------ Workspace / project ------------------
export enum WorkspaceRole {
  Owner = 'OWNER',
  Admin = 'ADMIN',
  Member = 'MEMBER',
  Viewer = 'VIEWER',
}

export enum ProjectStatus {
  Active = 'ACTIVE',
  Archived = 'ARCHIVED',
}

export enum SquadRole {
  Lead = 'LEAD',
  Member = 'MEMBER',
}

// ------------------ Task-level ------------------
export enum TaskType {
  Epic = 'EPIC',
  Task = 'TASK',
  Bug = 'BUG',
}

export enum TaskOverallStatus {
  Todo = 'TODO',
  Active = 'ACTIVE',
  Done = 'DONE',
  Cancelled = 'CANCELLED',
}

export enum TaskPriority {
  Urgent = 'URGENT',
  High = 'HIGH',
  Medium = 'MEDIUM',
  Low = 'LOW',
  None = 'NONE',
}

export enum TaskDoneStatus {
  PendingDeployment = 'PENDING_DEPLOYMENT',
  PendingDemo = 'PENDING_DEMO',
  PendingDocumentation = 'PENDING_DOCUMENTATION',
  Completed = 'COMPLETED',
}

// Simple container lifecycle used for EPIC tasks
export enum EpicStatus {
  Todo = 'TODO',
  InProgress = 'IN_PROGRESS',
  Completed = 'COMPLETED',
}

// ------------------ Phase types ------------------
export enum PhaseType {
  Design = 'DESIGN',
  Development = 'DEVELOPMENT',
}

// Design phase state machine (per §3 and §9)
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

// Development phase state machine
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

// Phase status as stored in DB: a union of DesignStatus + DevStatus.
// We persist as string and validate per phase type at the service layer.
export type AnyPhaseStatus = DesignStatus | DevStatus;

// ------------------ Phase assignment / review ------------------
export enum PhaseAssignmentRole {
  Assignee = 'ASSIGNEE',
  Reviewer = 'REVIEWER',
}

export enum ReviewRoundStatus {
  Pending = 'PENDING',
  InReview = 'IN_REVIEW',
  ChangesRequested = 'CHANGES_REQUESTED',
  Approved = 'APPROVED',
}

// ------------------ Time tracking categories ------------------
export enum TimeCategory {
  Support = 'SUPPORT',
  Documentation = 'DOCUMENTATION',
}

// ------------------ Dependencies ------------------
export enum DependencyType {
  FinishToStart = 'FINISH_TO_START',
  StartToStart = 'START_TO_START',
  FinishToFinish = 'FINISH_TO_FINISH',
  StartToFinish = 'START_TO_FINISH',
}

// ------------------ Activity log ------------------
export enum ActivityAction {
  Created = 'CREATED',
  Updated = 'UPDATED',
  Deleted = 'DELETED',
  Commented = 'COMMENTED',
  Assigned = 'ASSIGNED',
  StatusChanged = 'STATUS_CHANGED',
  PhaseStarted = 'PHASE_STARTED',
  PhaseCompleted = 'PHASE_COMPLETED',
  ReviewRequested = 'REVIEW_REQUESTED',
  ReviewCompleted = 'REVIEW_COMPLETED',
  ChangesRequested = 'CHANGES_REQUESTED',
  TimerStarted = 'TIMER_STARTED',
  TimerStopped = 'TIMER_STOPPED',
  Moved = 'MOVED',
  Imported = 'IMPORTED',
}

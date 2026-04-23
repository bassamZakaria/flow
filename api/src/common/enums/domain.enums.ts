// -----------------------------------------------------------------------------
// Domain enums — single source of truth for all status values in the system.
// Mirrors §3 "Key Enums" in docs/architecture.md.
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

// ------------------ Phases (lifecycle grouping) ------------------
export enum PhaseType {
  Design = 'DESIGN',
  Development = 'DEVELOPMENT',
  Demo = 'DEMO',
  Done = 'DONE',
}

// Status of a phase relative to its current attempt
export enum PhaseStatus {
  Pending = 'PENDING',
  Active = 'ACTIVE',
  Completed = 'COMPLETED',
}

// ------------------ Phase-specific statuses ------------------
export enum DesignStatus {
  Idle = 'IDLE',
  Design = 'DESIGN',
  DesignReview = 'DESIGN_REVIEW',
  FixDesignComments = 'FIX_DESIGN_COMMENTS',
  Done = 'DONE',
}

export enum DevStatus {
  Idle = 'IDLE',
  Development = 'DEVELOPMENT',
  PrReview = 'PR_REVIEW',
  FixDevComments = 'FIX_DEV_COMMENTS',
  Done = 'DONE',
}

export type AnyPhaseStatus = DesignStatus | DevStatus | PhaseStatus;

export enum PhaseAssignmentRole {
  Assignee = 'ASSIGNEE',
  Reviewer = 'REVIEWER',
}

// ------------------ Lifecycle ------------------
export enum LifecycleStepKey {
  Research = 'RESEARCH',
  PendingDesign = 'PENDING_DESIGN',
  Design = 'DESIGN',
  PendingDesignReview = 'PENDING_DESIGN_REVIEW',
  DesignReview = 'DESIGN_REVIEW',
  PendingFixDesignComments = 'PENDING_FIX_DESIGN_COMMENTS',
  FixDesignComments = 'FIX_DESIGN_COMMENTS',
  PendingDevelopment = 'PENDING_DEVELOPMENT',
  Development = 'DEVELOPMENT',
  PendingPrReview = 'PENDING_PR_REVIEW',
  PrReview = 'PR_REVIEW',
  PendingFixReviewComments = 'PENDING_FIX_REVIEW_COMMENTS',
  FixReviewComments = 'FIX_REVIEW_COMMENTS',
  PendingDemo = 'PENDING_DEMO',
  Demo = 'DEMO',
  PendingDeployment = 'PENDING_DEPLOYMENT',
  Deployed = 'DEPLOYED',
}

export enum LifecycleStepStatus {
  Todo = 'TODO',
  Active = 'ACTIVE',
  Done = 'DONE',
  Skipped = 'SKIPPED',
}

export const LIFECYCLE_STEP_ORDER: LifecycleStepKey[] = Object.values(LifecycleStepKey);

export const REVIEW_STEPS: LifecycleStepKey[] = [
  LifecycleStepKey.DesignReview,
  LifecycleStepKey.PrReview,
];

export const PENDING_STEPS: LifecycleStepKey[] = [
  LifecycleStepKey.PendingDesign,
  LifecycleStepKey.PendingDesignReview,
  LifecycleStepKey.PendingFixDesignComments,
  LifecycleStepKey.PendingDevelopment,
  LifecycleStepKey.PendingPrReview,
  LifecycleStepKey.PendingFixReviewComments,
  LifecycleStepKey.PendingDemo,
  LifecycleStepKey.PendingDeployment,
];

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
  LifecycleTransition = 'LIFECYCLE_TRANSITION',
  ReviewRequested = 'REVIEW_REQUESTED',
  ReviewCompleted = 'REVIEW_COMPLETED',
  ChangesRequested = 'CHANGES_REQUESTED',
  TimerStarted = 'TIMER_STARTED',
  TimerStopped = 'TIMER_STOPPED',
  Moved = 'MOVED',
  Imported = 'IMPORTED',
  Deployed = 'DEPLOYED',
  LifecycleReset = 'LIFECYCLE_RESET',
}

export enum WorkflowStatus {
  Active = 'ACTIVE',
  Inactive = 'INACTIVE',
}

export enum WorkflowVersionStatus {
  Draft = 'DRAFT',
  Published = 'PUBLISHED',
  Archived = 'ARCHIVED',
}

export enum WorkflowStepBehavior {
  Plain = 'PLAIN',
  PendingGate = 'PENDING_GATE',
  Dwell = 'DWELL',
  Review = 'REVIEW',
  BounceCheckpoint = 'BOUNCE_CHECKPOINT',
  Terminal = 'TERMINAL',
}

export enum WorkflowTransitionKind {
  Forward = 'FORWARD',
  Backward = 'BACKWARD',
  Bounce = 'BOUNCE',
  Conditional = 'CONDITIONAL',
}

export interface Workflow {
  uuid: string;
  name: string;
  description?: string | null;
  color: string;
  iconName?: string | null;
  status: WorkflowStatus;
  isSystem: boolean;
  currentVersion?: WorkflowVersion | null;
}

export interface WorkflowVersion {
  uuid: string;
  versionNumber: number;
  status: WorkflowVersionStatus;
  publishedAt?: string | null;
  notes?: string | null;
}

export interface WorkflowPhase {
  uuid: string;
  name: string;
  color: string;
  position: number;
}

export interface WorkflowStep {
  uuid: string;
  phaseUuid: string;
  name: string;
  behaviorKind: WorkflowStepBehavior;
  position: number;
  defaultEstimatedMinutes?: number | null;
  defaultAssigneeRole?: string | null;
  config: Record<string, unknown>;
  canvasX?: number | null;
  canvasY?: number | null;
}

export interface WorkflowTransition {
  uuid: string;
  fromStepUuid: string;
  toStepUuid: string;
  kind: WorkflowTransitionKind;
  label?: string | null;
}

export interface WorkflowDependency {
  uuid: string;
  blockerStepUuid: string;
  blockedStepUuid: string;
}

export interface WorkflowVersionTree {
  version: WorkflowVersion;
  phases: WorkflowPhase[];
  steps: WorkflowStep[];
  transitions: WorkflowTransition[];
  dependencies: WorkflowDependency[];
}

export interface ValidationIssue {
  code: string;
  message: string;
  stepUuid?: string;
  phaseUuid?: string;
}

export interface ValidationReport {
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

export interface MigrationPreview {
  added: WorkflowStep[];
  removed: WorkflowStep[];
  renamed: Array<{ from: WorkflowStep; to: WorkflowStep }>;
  kept: Array<{ from: WorkflowStep; to: WorkflowStep }>;
  currentMappable: boolean;
}

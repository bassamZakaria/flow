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
  Gate = 'GATE',
  Terminal = 'TERMINAL',
}

export interface Workflow {
  uuid: string;
  name: string;
  description?: string | null;
  color: string;
  iconName?: string | null;
  status: WorkflowStatus;
  isSystem: boolean;
  enforceConnections: boolean;
  autoMigrateOnPublish: boolean;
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
  config: Record<string, unknown>;
  canvasX?: number | null;
  canvasY?: number | null;
}

export interface WorkflowConnection {
  uuid: string;
  fromStepUuid: string;
  toStepUuid: string;
  label?: string | null;
}

export interface WorkflowVersionTree {
  version: WorkflowVersion;
  phases: WorkflowPhase[];
  steps: WorkflowStep[];
  connections: WorkflowConnection[];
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
  targetSteps: WorkflowStep[];
  removedWithUsage: Array<{ step: WorkflowStep; taskCount: number }>;
}

export interface ProjectMigrationPreview {
  /** Project-wide rollup of stranded removed steps. The picker reads from this. */
  aggregateRemovedWithUsage: Array<{ step: WorkflowStep; taskCount: number }>;
  tasks: Array<{ taskUuid: string; taskTitle: string; preview: MigrationPreview }>;
}

export interface WorkflowMigrationProjectSummary {
  projectUuid: string;
  projectName: string;
  taskUuids: string[];
  autoMigratableCount: number;
  needsMappingCount: number;
}

export interface WorkflowMigrationImpact {
  targetVersionUuid: string;
  targetSteps: WorkflowStep[];
  removedWithUsage: Array<{ step: WorkflowStep; taskCount: number }>;
  totalTasks: number;
  autoMigratableCount: number;
  needsMappingCount: number;
  projects: WorkflowMigrationProjectSummary[];
}

export interface WorkflowMigrationFailure {
  projectUuid: string;
  projectName: string;
  error: string;
}

export interface WorkflowMigrationResult {
  migratedProjects: number;
  migratedTasks: number;
  failures: WorkflowMigrationFailure[];
}

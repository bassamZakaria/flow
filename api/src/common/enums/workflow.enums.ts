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

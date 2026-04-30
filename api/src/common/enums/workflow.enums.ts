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

export enum WorkflowTransitionKind {
  Forward = 'FORWARD',
  Backward = 'BACKWARD',
  Bounce = 'BOUNCE',
  Conditional = 'CONDITIONAL',
}

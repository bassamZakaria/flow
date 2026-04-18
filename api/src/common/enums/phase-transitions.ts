import { LifecycleStepKey, LifecycleStepStatus, LIFECYCLE_STEP_ORDER, PENDING_STEPS, REVIEW_STEPS } from './domain.enums';

export { LIFECYCLE_STEP_ORDER, REVIEW_STEPS, PENDING_STEPS };

export function isReviewStep(stepKey: LifecycleStepKey): boolean {
  return REVIEW_STEPS.includes(stepKey);
}

export function isPendingStep(stepKey: LifecycleStepKey): boolean {
  return PENDING_STEPS.includes(stepKey);
}

export function stepPosition(stepKey: LifecycleStepKey): number {
  return LIFECYCLE_STEP_ORDER.indexOf(stepKey);
}

export type StepVisualState = 'done' | 'active' | 'upcoming' | 'skipped';

export function deriveStepVisualState(
  stepStatus: LifecycleStepStatus,
): StepVisualState {
  switch (stepStatus) {
    case LifecycleStepStatus.Done: return 'done';
    case LifecycleStepStatus.Active: return 'active';
    case LifecycleStepStatus.Skipped: return 'skipped';
    default: return 'upcoming';
  }
}

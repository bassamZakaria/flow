import { LifecycleStepKey, LifecycleStepStatus, LIFECYCLE_STEP_ORDER, PENDING_STEPS } from '@/core/types/domain';

export function getAllLifecycleSteps(): LifecycleStepKey[] {
  return LIFECYCLE_STEP_ORDER;
}

export function getWorkSteps(): LifecycleStepKey[] {
  return LIFECYCLE_STEP_ORDER.filter((s) => !PENDING_STEPS.includes(s));
}

export function isPendingStep(stepKey: LifecycleStepKey): boolean {
  return PENDING_STEPS.includes(stepKey);
}

export function isLifecycleDone(lifecycleStatus?: LifecycleStepKey | null): boolean {
  return lifecycleStatus === LifecycleStepKey.Deployed;
}

export function stepVisualState(status: LifecycleStepStatus): 'done' | 'active' | 'upcoming' | 'skipped' {
  switch (status) {
    case LifecycleStepStatus.Done: return 'done';
    case LifecycleStepStatus.Active: return 'active';
    case LifecycleStepStatus.Skipped: return 'skipped';
    default: return 'upcoming';
  }
}

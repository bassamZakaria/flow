// TODO(workflow-engine): rewrite — LifecycleStepKey removed; step identity is now by stepUuid
import { LifecycleStepStatus } from '@/core/types/domain';

export function getAllLifecycleSteps(): string[] {
  return [];
}

export function getWorkSteps(): string[] {
  return [];
}

export function isPendingStep(_stepKey: string): boolean {
  return false;
}

export function isLifecycleDone(_lifecycleStatus?: string | null): boolean {
  return false;
}

export function stepVisualState(status: LifecycleStepStatus): 'done' | 'active' | 'upcoming' | 'skipped' {
  switch (status) {
    case LifecycleStepStatus.Done: return 'done';
    case LifecycleStepStatus.Active: return 'active';
    case LifecycleStepStatus.Skipped: return 'skipped';
    default: return 'upcoming';
  }
}

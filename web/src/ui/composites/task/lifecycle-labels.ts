import type { WorkflowStep } from '@/core/types/workflow';
import { WorkflowStepBehavior } from '@/core/types/workflow';

export function stepDisplayLabel(step: WorkflowStep | null | undefined): string {
  return step?.name ?? '—';
}

export function isPendingStep(step: WorkflowStep | null | undefined): boolean {
  return step?.behaviorKind === WorkflowStepBehavior.PendingGate;
}

export function isReviewStep(step: WorkflowStep | null | undefined): boolean {
  return step?.behaviorKind === WorkflowStepBehavior.Review;
}

export function isTerminalStep(step: WorkflowStep | null | undefined): boolean {
  return step?.behaviorKind === WorkflowStepBehavior.Terminal;
}

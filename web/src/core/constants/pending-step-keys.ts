import { LifecycleStepKey } from '@/core/types/domain';

export const PENDING_STEP_KEYS: Set<LifecycleStepKey> = new Set([
  LifecycleStepKey.PendingDesign,
  LifecycleStepKey.PendingDesignReview,
  LifecycleStepKey.PendingFixDesignComments,
  LifecycleStepKey.PendingDevelopment,
  LifecycleStepKey.PendingPrReview,
  LifecycleStepKey.PendingFixReviewComments,
  LifecycleStepKey.PendingDemo,
  LifecycleStepKey.PendingDeployment,
]);

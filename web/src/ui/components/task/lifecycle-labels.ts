import { LifecycleStepKey, PhaseType } from '@/core/types/domain';

export const PHASE_LABELS: Record<PhaseType, string> = {
  [PhaseType.Design]: 'Design',
  [PhaseType.Development]: 'Development',
  [PhaseType.Demo]: 'Demo',
  [PhaseType.Done]: 'Done',
};

export const PHASE_CHIP_TONE: Record<PhaseType, string> = {
  [PhaseType.Design]: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
  [PhaseType.Development]: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  [PhaseType.Demo]: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  [PhaseType.Done]: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
};

export const LIFECYCLE_STEP_LABELS: Record<LifecycleStepKey, string> = {
  [LifecycleStepKey.Research]: 'Research',
  [LifecycleStepKey.PendingDesign]: 'Pending Design',
  [LifecycleStepKey.Design]: 'Design',
  [LifecycleStepKey.PendingDesignReview]: 'Pending Design Review',
  [LifecycleStepKey.DesignReview]: 'Design Review',
  [LifecycleStepKey.PendingFixDesignComments]: 'Pending Fix Design Comments',
  [LifecycleStepKey.FixDesignComments]: 'Fix Design Comments',
  [LifecycleStepKey.PendingDevelopment]: 'Pending Development',
  [LifecycleStepKey.Development]: 'Development',
  [LifecycleStepKey.PendingPrReview]: 'Pending PR Review',
  [LifecycleStepKey.PrReview]: 'PR Review',
  [LifecycleStepKey.PendingFixReviewComments]: 'Pending Fix Review',
  [LifecycleStepKey.FixReviewComments]: 'Fix Review',
  [LifecycleStepKey.PendingDemo]: 'Pending Demo',
  [LifecycleStepKey.Demo]: 'Demo',
  [LifecycleStepKey.PendingDeployment]: 'Pending Deployment',
  [LifecycleStepKey.Deployed]: 'Deployed',
};

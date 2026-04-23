import { LifecycleStepKey, PhaseType } from '@/common/enums/domain.enums';

/**
 * Maps each lifecycle step to the phase it belongs to.
 * Used by the lifecycle service for phase derivation and the migration
 * for backfilling the denormalized `phaseType` column.
 */
export const STEP_TO_PHASE: Record<LifecycleStepKey, PhaseType> = {
  [LifecycleStepKey.Research]: PhaseType.Design,
  [LifecycleStepKey.PendingDesign]: PhaseType.Design,
  [LifecycleStepKey.Design]: PhaseType.Design,
  [LifecycleStepKey.PendingDesignReview]: PhaseType.Design,
  [LifecycleStepKey.DesignReview]: PhaseType.Design,
  [LifecycleStepKey.PendingFixDesignComments]: PhaseType.Design,
  [LifecycleStepKey.FixDesignComments]: PhaseType.Design,

  [LifecycleStepKey.PendingDevelopment]: PhaseType.Development,
  [LifecycleStepKey.Development]: PhaseType.Development,
  [LifecycleStepKey.PendingPrReview]: PhaseType.Development,
  [LifecycleStepKey.PrReview]: PhaseType.Development,
  [LifecycleStepKey.PendingFixReviewComments]: PhaseType.Development,
  [LifecycleStepKey.FixReviewComments]: PhaseType.Development,

  [LifecycleStepKey.PendingDemo]: PhaseType.Demo,
  [LifecycleStepKey.Demo]: PhaseType.Demo,

  [LifecycleStepKey.PendingDeployment]: PhaseType.Done,
  [LifecycleStepKey.Deployed]: PhaseType.Done,
};

export const DESIGN_PHASE_STEPS: LifecycleStepKey[] = [
  LifecycleStepKey.Research,
  LifecycleStepKey.PendingDesign,
  LifecycleStepKey.Design,
  LifecycleStepKey.PendingDesignReview,
  LifecycleStepKey.DesignReview,
  LifecycleStepKey.PendingFixDesignComments,
  LifecycleStepKey.FixDesignComments,
];

export const DEVELOPMENT_PHASE_STEPS: LifecycleStepKey[] = [
  LifecycleStepKey.PendingDevelopment,
  LifecycleStepKey.Development,
  LifecycleStepKey.PendingPrReview,
  LifecycleStepKey.PrReview,
  LifecycleStepKey.PendingFixReviewComments,
  LifecycleStepKey.FixReviewComments,
];

export const DEMO_PHASE_STEPS: LifecycleStepKey[] = [
  LifecycleStepKey.PendingDemo,
  LifecycleStepKey.Demo,
];

export const DONE_PHASE_STEPS: LifecycleStepKey[] = [
  LifecycleStepKey.PendingDeployment,
  LifecycleStepKey.Deployed,
];

export function getStepsForPhase(phase: PhaseType): LifecycleStepKey[] {
  switch (phase) {
    case PhaseType.Design:
      return DESIGN_PHASE_STEPS;
    case PhaseType.Development:
      return DEVELOPMENT_PHASE_STEPS;
    case PhaseType.Demo:
      return DEMO_PHASE_STEPS;
    case PhaseType.Done:
      return DONE_PHASE_STEPS;
  }
}

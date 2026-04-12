import { DesignStatus, DevStatus, PhaseType, AnyPhaseStatus } from './domain.enums';

// Ordered list of Design-phase states (for "before/after current" derivation).
export const DESIGN_STATUS_ORDER: DesignStatus[] = [
  DesignStatus.Idle,
  DesignStatus.ResearchAndIdeation,
  DesignStatus.PendingDesign,
  DesignStatus.Design,
  DesignStatus.PendingDesignReview,
  DesignStatus.DesignReview,
  DesignStatus.PendingDesignCommentFixes,
  DesignStatus.FixDesignComments,
  DesignStatus.Completed,
];

export const DEV_STATUS_ORDER: DevStatus[] = [
  DevStatus.Idle,
  DevStatus.PendingDevelopment,
  DevStatus.Development,
  DevStatus.PendingPrReviewAndTest,
  DevStatus.PrReviewAndTest,
  DevStatus.PendingPrCommentFixes,
  DevStatus.FixPrComments,
  DevStatus.Completed,
];

// Status values that count as "step rows" on a phase (exclude Idle — not an
// actionable card — but keep Completed so it can show as ✓ when everything
// is done). Used when auto-creating phase_step records.
export const DESIGN_STEP_KEYS: DesignStatus[] = DESIGN_STATUS_ORDER.filter(
  (s) => s !== DesignStatus.Idle,
);

export const DEV_STEP_KEYS: DevStatus[] = DEV_STATUS_ORDER.filter(
  (s) => s !== DevStatus.Idle,
);

// Statuses that represent a "review is open" — when entering one of these
// the lifecycle service must create a new review_round row.
export const DESIGN_REVIEW_STATUSES: DesignStatus[] = [DesignStatus.DesignReview];
export const DEV_REVIEW_STATUSES: DevStatus[] = [DevStatus.PrReviewAndTest];

export function isDesignStatus(s: string): s is DesignStatus {
  return DESIGN_STATUS_ORDER.includes(s as DesignStatus);
}

export function isDevStatus(s: string): s is DevStatus {
  return DEV_STATUS_ORDER.includes(s as DevStatus);
}

export function phaseStatusOrder(phaseType: PhaseType): AnyPhaseStatus[] {
  return phaseType === PhaseType.Design ? DESIGN_STATUS_ORDER : DEV_STATUS_ORDER;
}

export function stepKeysForPhase(phaseType: PhaseType): AnyPhaseStatus[] {
  return phaseType === PhaseType.Design ? DESIGN_STEP_KEYS : DEV_STEP_KEYS;
}

/** Legal forward-transition graph per phase type. */
const DESIGN_TRANSITIONS: Record<DesignStatus, DesignStatus[]> = {
  [DesignStatus.Idle]: [DesignStatus.ResearchAndIdeation, DesignStatus.PendingDesign],
  [DesignStatus.ResearchAndIdeation]: [DesignStatus.PendingDesign, DesignStatus.Design],
  [DesignStatus.PendingDesign]: [DesignStatus.Design],
  [DesignStatus.Design]: [DesignStatus.PendingDesignReview, DesignStatus.DesignReview],
  [DesignStatus.PendingDesignReview]: [DesignStatus.DesignReview],
  // From review: approve → Completed, request changes → PendingFixes
  [DesignStatus.DesignReview]: [
    DesignStatus.Completed,
    DesignStatus.PendingDesignCommentFixes,
    DesignStatus.FixDesignComments,
  ],
  [DesignStatus.PendingDesignCommentFixes]: [DesignStatus.FixDesignComments],
  [DesignStatus.FixDesignComments]: [DesignStatus.PendingDesignReview, DesignStatus.DesignReview],
  [DesignStatus.Completed]: [],
};

const DEV_TRANSITIONS: Record<DevStatus, DevStatus[]> = {
  [DevStatus.Idle]: [DevStatus.PendingDevelopment, DevStatus.Development],
  [DevStatus.PendingDevelopment]: [DevStatus.Development],
  [DevStatus.Development]: [DevStatus.PendingPrReviewAndTest, DevStatus.PrReviewAndTest],
  [DevStatus.PendingPrReviewAndTest]: [DevStatus.PrReviewAndTest],
  [DevStatus.PrReviewAndTest]: [
    DevStatus.Completed,
    DevStatus.PendingPrCommentFixes,
    DevStatus.FixPrComments,
  ],
  [DevStatus.PendingPrCommentFixes]: [DevStatus.FixPrComments],
  [DevStatus.FixPrComments]: [DevStatus.PendingPrReviewAndTest, DevStatus.PrReviewAndTest],
  [DevStatus.Completed]: [],
};

export function canTransition(
  phaseType: PhaseType,
  from: AnyPhaseStatus,
  to: AnyPhaseStatus,
): boolean {
  if (from === to) return true; // idempotent
  if (phaseType === PhaseType.Design) {
    if (!isDesignStatus(from) || !isDesignStatus(to)) return false;
    return DESIGN_TRANSITIONS[from].includes(to);
  }
  if (!isDevStatus(from) || !isDevStatus(to)) return false;
  return DEV_TRANSITIONS[from].includes(to);
}

export function isReviewStatus(phaseType: PhaseType, status: AnyPhaseStatus): boolean {
  return phaseType === PhaseType.Design
    ? DESIGN_REVIEW_STATUSES.includes(status as DesignStatus)
    : DEV_REVIEW_STATUSES.includes(status as DevStatus);
}

export function isTerminalStatus(phaseType: PhaseType, status: AnyPhaseStatus): boolean {
  return phaseType === PhaseType.Design
    ? status === DesignStatus.Completed
    : status === DevStatus.Completed;
}

/**
 * Derive the visual state of each step for a given phase's current status.
 * Steps whose key comes before the current → done.
 * The step matching the current → active.
 * Steps after → upcoming.
 * When current === Completed, all steps are done.
 */
export type StepVisualState = 'done' | 'active' | 'upcoming';

export function deriveStepState(
  phaseType: PhaseType,
  currentStatus: AnyPhaseStatus,
  stepKey: AnyPhaseStatus,
): StepVisualState {
  const order = phaseStatusOrder(phaseType);
  const currIdx = order.indexOf(currentStatus);
  const stepIdx = order.indexOf(stepKey);
  if (currIdx < 0 || stepIdx < 0) return 'upcoming';
  if (isTerminalStatus(phaseType, currentStatus)) return 'done';
  if (stepIdx < currIdx) return 'done';
  if (stepIdx === currIdx) return 'active';
  return 'upcoming';
}

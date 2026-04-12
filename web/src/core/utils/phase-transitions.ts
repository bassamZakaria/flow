import { DesignStatus, DevStatus, PhaseType } from '@/core/types/domain';

const DESIGN_NEXT: Record<string, string[]> = {
  [DesignStatus.Idle]: [DesignStatus.ResearchAndIdeation],
  [DesignStatus.ResearchAndIdeation]: [DesignStatus.PendingDesign, DesignStatus.Design],
  [DesignStatus.PendingDesign]: [DesignStatus.Design],
  [DesignStatus.Design]: [DesignStatus.PendingDesignReview, DesignStatus.DesignReview],
  [DesignStatus.PendingDesignReview]: [DesignStatus.DesignReview],
  [DesignStatus.DesignReview]: [DesignStatus.Completed, DesignStatus.PendingDesignCommentFixes],
  [DesignStatus.PendingDesignCommentFixes]: [DesignStatus.FixDesignComments],
  [DesignStatus.FixDesignComments]: [DesignStatus.PendingDesignReview, DesignStatus.DesignReview],
  [DesignStatus.Completed]: [],
};

const DEV_NEXT: Record<string, string[]> = {
  [DevStatus.Idle]: [DevStatus.PendingDevelopment, DevStatus.Development],
  [DevStatus.PendingDevelopment]: [DevStatus.Development],
  [DevStatus.Development]: [DevStatus.PendingPrReviewAndTest, DevStatus.PrReviewAndTest],
  [DevStatus.PendingPrReviewAndTest]: [DevStatus.PrReviewAndTest],
  [DevStatus.PrReviewAndTest]: [DevStatus.Completed, DevStatus.PendingPrCommentFixes],
  [DevStatus.PendingPrCommentFixes]: [DevStatus.FixPrComments],
  [DevStatus.FixPrComments]: [DevStatus.PendingPrReviewAndTest, DevStatus.PrReviewAndTest],
  [DevStatus.Completed]: [],
};

export function getNextStatuses(phaseType: string, currentStatus: string): string[] {
  if (phaseType === PhaseType.Design) return DESIGN_NEXT[currentStatus] ?? [];
  return DEV_NEXT[currentStatus] ?? [];
}

export function isPhaseComplete(status: string): boolean {
  return status === DesignStatus.Completed || status === DevStatus.Completed;
}

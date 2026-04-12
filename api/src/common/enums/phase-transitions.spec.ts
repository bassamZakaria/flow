import {
  DESIGN_STATUS_ORDER,
  DEV_STATUS_ORDER,
  canTransition,
  deriveStepState,
  isReviewStatus,
  isTerminalStatus,
  stepKeysForPhase,
} from './phase-transitions';
import { DesignStatus, DevStatus, PhaseType } from './domain.enums';

describe('phase-transitions', () => {
  describe('canTransition (DESIGN)', () => {
    it('allows legal forward transitions', () => {
      expect(canTransition(PhaseType.Design, DesignStatus.Idle, DesignStatus.ResearchAndIdeation)).toBe(true);
      expect(canTransition(PhaseType.Design, DesignStatus.Design, DesignStatus.DesignReview)).toBe(true);
      expect(canTransition(PhaseType.Design, DesignStatus.DesignReview, DesignStatus.Completed)).toBe(true);
    });

    it('rejects illegal skips', () => {
      expect(canTransition(PhaseType.Design, DesignStatus.Idle, DesignStatus.DesignReview)).toBe(false);
      expect(canTransition(PhaseType.Design, DesignStatus.Completed, DesignStatus.Design)).toBe(false);
    });

    it('allows review → revert path (changes requested)', () => {
      expect(canTransition(PhaseType.Design, DesignStatus.DesignReview, DesignStatus.PendingDesignCommentFixes)).toBe(true);
      expect(canTransition(PhaseType.Design, DesignStatus.FixDesignComments, DesignStatus.PendingDesignReview)).toBe(true);
    });

    it('is idempotent for same-status transitions', () => {
      expect(canTransition(PhaseType.Design, DesignStatus.Design, DesignStatus.Design)).toBe(true);
    });
  });

  describe('canTransition (DEVELOPMENT)', () => {
    it('allows the full forward path', () => {
      const path: DevStatus[] = [
        DevStatus.Idle,
        DevStatus.PendingDevelopment,
        DevStatus.Development,
        DevStatus.PendingPrReviewAndTest,
        DevStatus.PrReviewAndTest,
        DevStatus.Completed,
      ];
      for (let i = 0; i < path.length - 1; i++) {
        expect(canTransition(PhaseType.Development, path[i], path[i + 1])).toBe(true);
      }
    });

    it('rejects cross-phase statuses', () => {
      expect(canTransition(PhaseType.Development, DevStatus.Idle, DesignStatus.Design as unknown as DevStatus)).toBe(false);
    });
  });

  describe('deriveStepState', () => {
    it('matches before/active/after against the current status pointer', () => {
      expect(deriveStepState(PhaseType.Design, DesignStatus.Design, DesignStatus.ResearchAndIdeation)).toBe('done');
      expect(deriveStepState(PhaseType.Design, DesignStatus.Design, DesignStatus.Design)).toBe('active');
      expect(deriveStepState(PhaseType.Design, DesignStatus.Design, DesignStatus.DesignReview)).toBe('upcoming');
    });

    it('marks all steps done when phase is completed', () => {
      for (const key of stepKeysForPhase(PhaseType.Design)) {
        expect(deriveStepState(PhaseType.Design, DesignStatus.Completed, key)).toBe('done');
      }
    });

    it('handles revert — steps after current become upcoming again', () => {
      // After a review-cycle revert, the phase is at PendingDesignCommentFixes (idx 6).
      // Steps before that (including DesignReview we just left) are done; steps
      // after (FixDesignComments, Completed) are upcoming.
      expect(deriveStepState(PhaseType.Design, DesignStatus.PendingDesignCommentFixes, DesignStatus.Design)).toBe('done');
      expect(deriveStepState(PhaseType.Design, DesignStatus.PendingDesignCommentFixes, DesignStatus.DesignReview)).toBe('done');
      expect(deriveStepState(PhaseType.Design, DesignStatus.PendingDesignCommentFixes, DesignStatus.PendingDesignCommentFixes)).toBe('active');
      expect(deriveStepState(PhaseType.Design, DesignStatus.PendingDesignCommentFixes, DesignStatus.FixDesignComments)).toBe('upcoming');
      expect(deriveStepState(PhaseType.Design, DesignStatus.PendingDesignCommentFixes, DesignStatus.Completed)).toBe('upcoming');
    });
  });

  describe('isReviewStatus / isTerminalStatus', () => {
    it('identifies review states per phase', () => {
      expect(isReviewStatus(PhaseType.Design, DesignStatus.DesignReview)).toBe(true);
      expect(isReviewStatus(PhaseType.Design, DesignStatus.Design)).toBe(false);
      expect(isReviewStatus(PhaseType.Development, DevStatus.PrReviewAndTest)).toBe(true);
    });

    it('identifies terminal states', () => {
      expect(isTerminalStatus(PhaseType.Design, DesignStatus.Completed)).toBe(true);
      expect(isTerminalStatus(PhaseType.Design, DesignStatus.Design)).toBe(false);
      expect(isTerminalStatus(PhaseType.Development, DevStatus.Completed)).toBe(true);
    });
  });

  describe('status order constants', () => {
    it('has Idle first and Completed last', () => {
      expect(DESIGN_STATUS_ORDER[0]).toBe(DesignStatus.Idle);
      expect(DESIGN_STATUS_ORDER[DESIGN_STATUS_ORDER.length - 1]).toBe(DesignStatus.Completed);
      expect(DEV_STATUS_ORDER[0]).toBe(DevStatus.Idle);
      expect(DEV_STATUS_ORDER[DEV_STATUS_ORDER.length - 1]).toBe(DevStatus.Completed);
    });
  });
});

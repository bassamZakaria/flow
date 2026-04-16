import {
  DESIGN_STATUS_ORDER,
  DEV_STATUS_ORDER,
  DESIGN_STEP_KEYS,
  DEV_STEP_KEYS,
  DESIGN_REVIEW_STATUSES,
  DEV_REVIEW_STATUSES,
  canTransition,
  deriveStepState,
  isReviewStatus,
  isTerminalStatus,
  isDesignStatus,
  isDevStatus,
  phaseStatusOrder,
  stepKeysForPhase,
} from './phase-transitions';
import { DesignStatus, DevStatus, PhaseType, AnyPhaseStatus } from './domain.enums';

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

  describe('canTransition — Design comprehensive', () => {
    it('every adjacent pair in the forward path (up to review) is valid', () => {
      const forwardPath: DesignStatus[] = [
        DesignStatus.Idle,
        DesignStatus.ResearchAndIdeation,
        DesignStatus.PendingDesign,
        DesignStatus.Design,
        DesignStatus.PendingDesignReview,
        DesignStatus.DesignReview,
        DesignStatus.Completed,
      ];
      for (let i = 0; i < forwardPath.length - 1; i++) {
        expect(canTransition(PhaseType.Design, forwardPath[i], forwardPath[i + 1])).toBe(true);
      }
    });

    it('revert path: DesignReview → PendingDesignCommentFixes → FixDesignComments → PendingDesignReview', () => {
      expect(canTransition(PhaseType.Design, DesignStatus.DesignReview, DesignStatus.PendingDesignCommentFixes)).toBe(true);
      expect(canTransition(PhaseType.Design, DesignStatus.PendingDesignCommentFixes, DesignStatus.FixDesignComments)).toBe(true);
      expect(canTransition(PhaseType.Design, DesignStatus.FixDesignComments, DesignStatus.PendingDesignReview)).toBe(true);
    });

    it('Idle → PendingDesign (skip research)', () => {
      expect(canTransition(PhaseType.Design, DesignStatus.Idle, DesignStatus.PendingDesign)).toBe(
        true,
      );
    });

    it('Design → DesignReview (skip pending review)', () => {
      expect(canTransition(PhaseType.Design, DesignStatus.Design, DesignStatus.DesignReview)).toBe(
        true,
      );
    });

    it('Completed → every other status is rejected', () => {
      for (const s of DESIGN_STATUS_ORDER) {
        if (s === DesignStatus.Completed) continue;
        expect(canTransition(PhaseType.Design, DesignStatus.Completed, s)).toBe(false);
      }
    });

    it('every status → Idle is rejected (except Idle→Idle)', () => {
      for (const s of DESIGN_STATUS_ORDER) {
        const expected = s === DesignStatus.Idle;
        expect(canTransition(PhaseType.Design, s, DesignStatus.Idle)).toBe(expected);
      }
    });

    it('DesignReview → FixDesignComments (direct fix)', () => {
      expect(
        canTransition(
          PhaseType.Design,
          DesignStatus.DesignReview,
          DesignStatus.FixDesignComments,
        ),
      ).toBe(true);
    });
  });

  describe('canTransition — Dev comprehensive', () => {
    it('every adjacent pair in the forward path (up to review) is valid', () => {
      const forwardPath: DevStatus[] = [
        DevStatus.Idle,
        DevStatus.PendingDevelopment,
        DevStatus.Development,
        DevStatus.PendingPrReviewAndTest,
        DevStatus.PrReviewAndTest,
        DevStatus.Completed,
      ];
      for (let i = 0; i < forwardPath.length - 1; i++) {
        expect(canTransition(PhaseType.Development, forwardPath[i], forwardPath[i + 1])).toBe(true);
      }
    });

    it('revert path: PrReviewAndTest → PendingPrCommentFixes → FixPrComments → PendingPrReviewAndTest', () => {
      expect(canTransition(PhaseType.Development, DevStatus.PrReviewAndTest, DevStatus.PendingPrCommentFixes)).toBe(true);
      expect(canTransition(PhaseType.Development, DevStatus.PendingPrCommentFixes, DevStatus.FixPrComments)).toBe(true);
      expect(canTransition(PhaseType.Development, DevStatus.FixPrComments, DevStatus.PendingPrReviewAndTest)).toBe(true);
    });

    it('Idle → Development (skip pending)', () => {
      expect(
        canTransition(PhaseType.Development, DevStatus.Idle, DevStatus.Development),
      ).toBe(true);
    });

    it('Development → PrReviewAndTest (skip pending)', () => {
      expect(
        canTransition(PhaseType.Development, DevStatus.Development, DevStatus.PrReviewAndTest),
      ).toBe(true);
    });

    it('Completed → every other status is rejected', () => {
      for (const s of DEV_STATUS_ORDER) {
        if (s === DevStatus.Completed) continue;
        expect(canTransition(PhaseType.Development, DevStatus.Completed, s)).toBe(false);
      }
    });

    it('PrReviewAndTest → FixPrComments (direct fix)', () => {
      expect(
        canTransition(
          PhaseType.Development,
          DevStatus.PrReviewAndTest,
          DevStatus.FixPrComments,
        ),
      ).toBe(true);
    });
  });

  describe('canTransition — edge cases', () => {
    it('invalid string as status returns false', () => {
      expect(canTransition(PhaseType.Design, 'NOT_A_STATUS' as AnyPhaseStatus, DesignStatus.Design)).toBe(false);
      expect(canTransition(PhaseType.Development, DevStatus.Idle, 'BOGUS' as AnyPhaseStatus)).toBe(false);
    });

    it('empty string returns false when from !== to', () => {
      expect(canTransition(PhaseType.Design, '' as AnyPhaseStatus, DesignStatus.Design)).toBe(false);
      expect(canTransition(PhaseType.Development, DevStatus.Idle, '' as AnyPhaseStatus)).toBe(false);
    });

    it('empty string === empty string returns true (idempotent short-circuit)', () => {
      expect(canTransition(PhaseType.Design, '' as AnyPhaseStatus, '' as AnyPhaseStatus)).toBe(true);
    });

    it('null/undefined cast as string returns false', () => {
      expect(canTransition(PhaseType.Design, null as unknown as AnyPhaseStatus, DesignStatus.Design)).toBe(false);
      expect(canTransition(PhaseType.Development, undefined as unknown as AnyPhaseStatus, DevStatus.Idle)).toBe(false);
    });

    it('Design status used in Dev phase returns false', () => {
      expect(
        canTransition(
          PhaseType.Development,
          DesignStatus.Design as unknown as DevStatus,
          DesignStatus.DesignReview as unknown as DevStatus,
        ),
      ).toBe(false);
    });

    it('Dev status used in Design phase returns false', () => {
      expect(
        canTransition(
          PhaseType.Design,
          DevStatus.Development as unknown as DesignStatus,
          DevStatus.PrReviewAndTest as unknown as DesignStatus,
        ),
      ).toBe(false);
    });
  });

  describe('isDesignStatus / isDevStatus', () => {
    it('every DesignStatus value returns true for isDesignStatus', () => {
      for (const s of Object.values(DesignStatus)) {
        expect(isDesignStatus(s)).toBe(true);
      }
    });

    it('every DevStatus value returns true for isDevStatus', () => {
      for (const s of Object.values(DevStatus)) {
        expect(isDevStatus(s)).toBe(true);
      }
    });

    it('random strings return false', () => {
      expect(isDesignStatus('RANDOM')).toBe(false);
      expect(isDevStatus('RANDOM')).toBe(false);
      expect(isDesignStatus('')).toBe(false);
      expect(isDevStatus('')).toBe(false);
    });

    it('DevStatus values return false for isDesignStatus (phase-specific statuses)', () => {
      const devOnly = Object.values(DevStatus).filter(
        (s) => !Object.values(DesignStatus).includes(s as unknown as DesignStatus),
      );
      for (const s of devOnly) {
        expect(isDesignStatus(s)).toBe(false);
      }
    });

    it('DesignStatus values return false for isDevStatus (phase-specific statuses)', () => {
      const designOnly = Object.values(DesignStatus).filter(
        (s) => !Object.values(DevStatus).includes(s as unknown as DevStatus),
      );
      for (const s of designOnly) {
        expect(isDevStatus(s)).toBe(false);
      }
    });

    it('IDLE and COMPLETED exist in both enums and return true for both guards', () => {
      expect(isDesignStatus('IDLE')).toBe(true);
      expect(isDevStatus('IDLE')).toBe(true);
      expect(isDesignStatus('COMPLETED')).toBe(true);
      expect(isDevStatus('COMPLETED')).toBe(true);
    });
  });

  describe('phaseStatusOrder', () => {
    it('Design order starts with IDLE and ends with COMPLETED', () => {
      const order = phaseStatusOrder(PhaseType.Design);
      expect(order[0]).toBe(DesignStatus.Idle);
      expect(order[order.length - 1]).toBe(DesignStatus.Completed);
    });

    it('Dev order starts with IDLE and ends with COMPLETED', () => {
      const order = phaseStatusOrder(PhaseType.Development);
      expect(order[0]).toBe(DevStatus.Idle);
      expect(order[order.length - 1]).toBe(DevStatus.Completed);
    });

    it('Design has 9 statuses, Dev has 8', () => {
      expect(phaseStatusOrder(PhaseType.Design)).toHaveLength(9);
      expect(phaseStatusOrder(PhaseType.Development)).toHaveLength(8);
    });
  });

  describe('stepKeysForPhase', () => {
    it('Design step keys exclude IDLE (8 keys)', () => {
      const keys = stepKeysForPhase(PhaseType.Design);
      expect(keys).toHaveLength(8);
      expect(keys).not.toContain(DesignStatus.Idle);
    });

    it('Dev step keys exclude IDLE (7 keys)', () => {
      const keys = stepKeysForPhase(PhaseType.Development);
      expect(keys).toHaveLength(7);
      expect(keys).not.toContain(DevStatus.Idle);
    });
  });

  describe('deriveStepState — Dev phase', () => {
    it('DEVELOPMENT: PendingDevelopment=done, Development=active, PendingPrReviewAndTest=upcoming', () => {
      expect(deriveStepState(PhaseType.Development, DevStatus.Development, DevStatus.PendingDevelopment)).toBe('done');
      expect(deriveStepState(PhaseType.Development, DevStatus.Development, DevStatus.Development)).toBe('active');
      expect(deriveStepState(PhaseType.Development, DevStatus.Development, DevStatus.PendingPrReviewAndTest)).toBe('upcoming');
    });

    it('COMPLETED: all dev steps are done', () => {
      for (const key of stepKeysForPhase(PhaseType.Development)) {
        expect(deriveStepState(PhaseType.Development, DevStatus.Completed, key)).toBe('done');
      }
    });

    it('IDLE: all steps are upcoming', () => {
      for (const key of stepKeysForPhase(PhaseType.Development)) {
        expect(deriveStepState(PhaseType.Development, DevStatus.Idle, key)).toBe('upcoming');
      }
    });
  });

  describe('deriveStepState — review revert scenarios', () => {
    it('after revert to PendingPrCommentFixes: earlier steps done, current active, later upcoming', () => {
      expect(deriveStepState(PhaseType.Development, DevStatus.PendingPrCommentFixes, DevStatus.Development)).toBe('done');
      expect(deriveStepState(PhaseType.Development, DevStatus.PendingPrCommentFixes, DevStatus.PrReviewAndTest)).toBe('done');
      expect(deriveStepState(PhaseType.Development, DevStatus.PendingPrCommentFixes, DevStatus.PendingPrCommentFixes)).toBe('active');
      expect(deriveStepState(PhaseType.Development, DevStatus.PendingPrCommentFixes, DevStatus.FixPrComments)).toBe('upcoming');
    });

    it('step states are derived purely from position — second revert yields same pattern', () => {
      expect(deriveStepState(PhaseType.Development, DevStatus.PendingPrCommentFixes, DevStatus.PendingDevelopment)).toBe('done');
      expect(deriveStepState(PhaseType.Development, DevStatus.PendingPrCommentFixes, DevStatus.PendingPrReviewAndTest)).toBe('done');
      expect(deriveStepState(PhaseType.Development, DevStatus.PendingPrCommentFixes, DevStatus.PendingPrCommentFixes)).toBe('active');
      expect(deriveStepState(PhaseType.Development, DevStatus.PendingPrCommentFixes, DevStatus.Completed)).toBe('upcoming');
    });
  });
});

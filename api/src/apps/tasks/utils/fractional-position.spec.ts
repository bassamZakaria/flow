import { computeNewPosition, needsRebalance, rebalanceSequence, POSITION_STEP } from './fractional-position';

describe('fractional-position', () => {
  describe('computeNewPosition', () => {
    it('returns POSITION_STEP when empty (no neighbors)', () => {
      expect(computeNewPosition(undefined, undefined)).toBe(POSITION_STEP);
    });

    it('appends past the max when no after', () => {
      expect(computeNewPosition(1000, undefined)).toBe(2000);
    });

    it('prepends before the min when no before', () => {
      expect(computeNewPosition(undefined, 1000)).toBe(0);
    });

    it('inserts at the midpoint of two neighbors', () => {
      expect(computeNewPosition(100, 200)).toBe(150);
    });

    it('handles fractional midpoints', () => {
      expect(computeNewPosition(100, 150)).toBe(125);
      expect(computeNewPosition(100, 125)).toBe(112.5);
    });
  });

  describe('needsRebalance', () => {
    it('is false for well-separated positions', () => {
      expect(needsRebalance(100, 200)).toBe(false);
    });

    it('is true when the gap is below the threshold', () => {
      expect(needsRebalance(100, 100.00001)).toBe(true);
    });
  });

  describe('rebalanceSequence', () => {
    it('produces evenly-spaced positions at POSITION_STEP intervals', () => {
      expect(rebalanceSequence(4)).toEqual([1000, 2000, 3000, 4000]);
    });

    it('returns empty for zero count', () => {
      expect(rebalanceSequence(0)).toEqual([]);
    });
  });
});

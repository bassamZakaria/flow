import { sqlTruncFor } from './param-fragments';

describe('sqlTruncFor', () => {
  it.each(['day', 'week', 'month'] as const)('returns %s verbatim', (g) => {
    expect(sqlTruncFor(g)).toBe(g);
  });

  it('throws on anything else (defense at the interpolation site)', () => {
    expect(() => sqlTruncFor("day'); DROP TABLE task;--" as never)).toThrow(/granularity/i);
  });

  it('throws on undefined', () => {
    expect(() => sqlTruncFor(undefined as never)).toThrow(/granularity/i);
  });

  it('throws on prototype-chain keys', () => {
    expect(() => sqlTruncFor('constructor' as never)).toThrow(/granularity/i);
  });
});

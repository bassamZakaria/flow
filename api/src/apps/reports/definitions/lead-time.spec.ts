import { leadTimeDefinition } from './lead-time';
import type { ReportContext } from './types';

function makeContext(rawRows: Array<Record<string, unknown>>): ReportContext {
  const qb: Record<string, unknown> = {};
  const chain = (val?: unknown) => () => (val === undefined ? qb : val);
  qb.select = chain();
  qb.addSelect = chain();
  qb.from = chain();
  qb.innerJoin = chain();
  qb.leftJoin = chain();
  qb.where = chain();
  qb.andWhere = chain();
  qb.groupBy = chain();
  qb.orderBy = chain();
  qb.getRawMany = jest.fn().mockResolvedValue(rawRows);
  return {
    workspaceId: 1,
    workspaceUuid: 'ws-uuid',
    userId: null,
    dataSource: { createQueryBuilder: () => qb } as unknown as ReportContext['dataSource'],
  };
}

describe('leadTimeDefinition', () => {
  it('exposes series-shaped metadata', () => {
    expect(leadTimeDefinition.key).toBe('lead-time');
    expect(leadTimeDefinition.defaultView).toBe('series');
  });

  it('produces avg-lead-time and completed series', async () => {
    const ctx = makeContext([
      { bucket: new Date('2026-01-01'), avgHours: 12.4, count: 4 },
      { bucket: new Date('2026-01-08'), avgHours: 22.0, count: 6 },
    ]);
    const res = await leadTimeDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' }, granularity: 'week' },
      ctx,
    );
    expect(res.series).toHaveLength(2);
    expect(res.series![0].name).toBe('Avg lead time (h)');
    expect(res.series![1].name).toBe('Completed');
    expect(res.summary?.completed).toBe(10);
    // weighted avg: (12.4*4 + 22*6) / 10 = (49.6 + 132)/10 = 18.16 → 18.2
    expect(res.summary?.avgHours).toBe(18.2);
  });

  it('handles empty data', async () => {
    const ctx = makeContext([]);
    const res = await leadTimeDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' } },
      ctx,
    );
    expect(res.summary?.completed).toBe(0);
    expect(res.summary?.avgHours).toBe(0);
  });
});

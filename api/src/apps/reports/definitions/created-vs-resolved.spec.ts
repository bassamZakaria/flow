import { createdVsResolvedDefinition } from './created-vs-resolved';
import type { ReportContext } from './types';

function makeContext(createdRows: Array<{ bucket: Date; count: number }>, resolvedRows: Array<{ bucket: Date; count: number }>): ReportContext {
  let call = 0;
  const buildQb = () => {
    const qb: Record<string, unknown> = {};
    const chain = () => () => qb;
    qb.select = chain();
    qb.addSelect = chain();
    qb.from = chain();
    qb.innerJoin = chain();
    qb.leftJoin = chain();
    qb.where = chain();
    qb.andWhere = chain();
    qb.groupBy = chain();
    qb.orderBy = chain();
    qb.getRawMany = jest.fn().mockImplementation(() => {
      call += 1;
      return Promise.resolve(call === 1 ? createdRows : resolvedRows);
    });
    return qb;
  };
  return {
    workspaceId: 1,
    workspaceUuid: 'ws-uuid',
    userId: null,
    dataSource: { createQueryBuilder: () => buildQb() } as unknown as ReportContext['dataSource'],
  };
}

describe('createdVsResolvedDefinition', () => {
  it('exposes series metadata', () => {
    expect(createdVsResolvedDefinition.key).toBe('created-vs-resolved');
    expect(createdVsResolvedDefinition.defaultView).toBe('series');
  });

  it('returns Created and Resolved series with totals', async () => {
    const ctx = makeContext(
      [
        { bucket: new Date('2026-01-01'), count: 5 },
        { bucket: new Date('2026-01-02'), count: 3 },
      ],
      [{ bucket: new Date('2026-01-01'), count: 4 }],
    );
    const res = await createdVsResolvedDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' }, granularity: 'day', scope: {} },
      ctx,
    );
    expect(res.shape).toBe('series');
    expect(res.series).toHaveLength(2);
    expect(res.series![0].name).toBe('Created');
    expect(res.series![1].name).toBe('Resolved');
    expect(res.summary?.totalCreated).toBe(8);
    expect(res.summary?.totalResolved).toBe(4);
    expect(res.summary?.net).toBe(4);
  });

  it('handles empty range', async () => {
    const ctx = makeContext([], []);
    const res = await createdVsResolvedDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-02' }, scope: {} },
      ctx,
    );
    expect(res.summary?.totalCreated).toBe(0);
    expect(res.summary?.totalResolved).toBe(0);
  });
});

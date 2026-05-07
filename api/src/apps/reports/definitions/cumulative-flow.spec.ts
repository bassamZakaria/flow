import { cumulativeFlowDefinition } from './cumulative-flow';
import type { ReportContext } from './types';

function makeContext(rawRows: Array<Record<string, unknown>>): ReportContext {
  const qb: Record<string, unknown> = {};
  const chain = (val?: unknown) => () => (val === undefined ? qb : val);
  qb.select = chain();
  qb.addSelect = chain();
  qb.from = chain();
  qb.leftJoin = chain();
  qb.where = chain();
  qb.andWhere = chain();
  qb.groupBy = chain();
  qb.orderBy = chain();
  qb.setParameter = chain();
  qb.getRawMany = jest.fn().mockResolvedValue(rawRows);
  return {
    workspaceId: 1,
    workspaceUuid: 'ws-uuid',
    userId: null,
    dataSource: { createQueryBuilder: () => qb } as unknown as ReportContext['dataSource'],
  };
}

describe('cumulativeFlowDefinition', () => {
  it('exposes series-shaped metadata', () => {
    expect(cumulativeFlowDefinition.key).toBe('cumulative-flow');
    expect(cumulativeFlowDefinition.defaultView).toBe('series');
  });

  it('emits Open and Done series and tracks peak open count', async () => {
    const ctx = makeContext([
      { bucket: new Date('2026-01-01'), done: 0, open: 5, total: 5 },
      { bucket: new Date('2026-01-02'), done: 2, open: 6, total: 8 },
      { bucket: new Date('2026-01-03'), done: 5, open: 4, total: 9 },
    ]);
    const res = await cumulativeFlowDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-03' } },
      ctx,
    );
    expect(res.series).toHaveLength(2);
    expect(res.series![0].name).toBe('Open');
    expect(res.series![1].name).toBe('Done');
    // open derived as total - done: 5, 6, 4
    expect(res.summary?.peakOpen).toBe(6);
    expect(res.summary?.endingOpen).toBe(4);
    expect(res.summary?.endingDone).toBe(5);
  });

  it('handles empty results', async () => {
    const ctx = makeContext([]);
    const res = await cumulativeFlowDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-03' } },
      ctx,
    );
    expect(res.summary?.buckets).toBe(0);
    expect(res.summary?.peakOpen).toBe(0);
  });
});

import { bugTrendsDefinition } from './bug-trends';
import type { ReportContext } from './types';

function makeContext(plan: {
  created: Array<Record<string, unknown>>;
  resolved: Array<Record<string, unknown>>;
  openCount: number;
}): ReportContext {
  let call = 0;
  const factory = () => {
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
    qb.getRawMany = jest.fn().mockImplementation(() => {
      call += 1;
      if (call === 1) return Promise.resolve(plan.created);
      if (call === 2) return Promise.resolve(plan.resolved);
      return Promise.resolve([]);
    });
    qb.getRawOne = jest.fn().mockResolvedValue({ count: plan.openCount });
    return qb;
  };
  return {
    workspaceId: 1,
    workspaceUuid: 'ws-uuid',
    userId: null,
    dataSource: {
      createQueryBuilder: () => factory(),
    } as unknown as ReportContext['dataSource'],
  };
}

describe('bugTrendsDefinition', () => {
  it('exposes series-shaped metadata', () => {
    expect(bugTrendsDefinition.key).toBe('bug-trends');
    expect(bugTrendsDefinition.defaultView).toBe('series');
  });

  it('emits two series and surfaces net + open count', async () => {
    const ctx = makeContext({
      created: [
        { bucket: new Date('2026-01-01'), count: 6 },
        { bucket: new Date('2026-01-08'), count: 4 },
      ],
      resolved: [
        { bucket: new Date('2026-01-01'), count: 3 },
        { bucket: new Date('2026-01-08'), count: 5 },
      ],
      openCount: 12,
    });
    const res = await bugTrendsDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' } },
      ctx,
    );
    expect(res.series).toHaveLength(2);
    expect(res.summary?.created).toBe(10);
    expect(res.summary?.resolved).toBe(8);
    expect(res.summary?.net).toBe(2);
    expect(res.summary?.currentlyOpen).toBe(12);
  });
});

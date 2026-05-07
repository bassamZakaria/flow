import { prThroughputDefinition } from './pr-throughput';
import type { ReportContext } from './types';

function makeContext(plan: {
  opened: Array<Record<string, unknown>>;
  merged: Array<Record<string, unknown>>;
  closed: Array<Record<string, unknown>>;
}): ReportContext {
  let call = 0;
  const factory = () => {
    const qb: Record<string, unknown> = {};
    const chain = (val?: unknown) => () => (val === undefined ? qb : val);
    qb.select = chain();
    qb.addSelect = chain();
    qb.from = chain();
    qb.innerJoin = chain();
    qb.where = chain();
    qb.andWhere = chain();
    qb.groupBy = chain();
    qb.orderBy = chain();
    qb.getRawMany = jest.fn().mockImplementation(() => {
      call += 1;
      if (call === 1) return Promise.resolve(plan.opened);
      if (call === 2) return Promise.resolve(plan.merged);
      return Promise.resolve(plan.closed);
    });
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

describe('prThroughputDefinition', () => {
  it('exposes series-shaped metadata', () => {
    expect(prThroughputDefinition.key).toBe('pr-throughput');
    expect(prThroughputDefinition.defaultView).toBe('series');
  });

  it('emits opened / merged / closed series with merge rate', async () => {
    const ctx = makeContext({
      opened: [{ bucket: new Date('2026-01-01'), count: 10 }],
      merged: [{ bucket: new Date('2026-01-01'), count: 6 }],
      closed: [{ bucket: new Date('2026-01-01'), count: 1 }],
    });
    const res = await prThroughputDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' } },
      ctx,
    );
    expect(res.series).toHaveLength(3);
    expect(res.summary?.opened).toBe(10);
    expect(res.summary?.merged).toBe(6);
    expect(res.summary?.closed).toBe(1);
    expect(res.summary?.mergeRate).toBe('60%');
  });
});

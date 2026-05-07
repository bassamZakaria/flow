import { burnupDefinition } from './burnup';
import type { ReportContext } from './types';

function makeContext(plan: {
  created: Array<Record<string, unknown>>;
  completed: Array<Record<string, unknown>>;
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
      return Promise.resolve(plan.completed);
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

describe('burnupDefinition', () => {
  it('exposes series-shaped metadata', () => {
    expect(burnupDefinition.key).toBe('burnup');
    expect(burnupDefinition.defaultView).toBe('series');
  });

  it('emits cumulative Scope and Completed series', async () => {
    const ctx = makeContext({
      created: [
        { bucket: new Date('2026-01-01'), count: 4 },
        { bucket: new Date('2026-01-02'), count: 3 },
        { bucket: new Date('2026-01-03'), count: 1 },
      ],
      completed: [
        { bucket: new Date('2026-01-02'), count: 2 },
        { bucket: new Date('2026-01-03'), count: 3 },
      ],
    });
    const res = await burnupDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-03' } },
      ctx,
    );
    expect(res.series).toHaveLength(2);
    // scope cumulative: 4, 7, 8
    expect(res.series![0].points.map((p) => p.y)).toEqual([4, 7, 8]);
    // completed cumulative: 2, 5
    expect(res.series![1].points.map((p) => p.y)).toEqual([2, 5]);
    expect(res.summary?.finalScope).toBe(8);
    expect(res.summary?.finalCompleted).toBe(5);
    expect(res.summary?.remaining).toBe(3);
    expect(res.summary?.completionPct).toBe('63%');
  });

  it('handles empty data', async () => {
    const ctx = makeContext({ created: [], completed: [] });
    const res = await burnupDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-03' } },
      ctx,
    );
    expect(res.summary?.finalScope).toBe(0);
    expect(res.summary?.completionPct).toBe('—');
  });
});

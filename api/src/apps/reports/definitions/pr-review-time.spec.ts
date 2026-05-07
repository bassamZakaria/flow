import { prReviewTimeDefinition } from './pr-review-time';
import type { ReportContext } from './types';

function makeContext(rawRows: Array<Record<string, unknown>>): ReportContext {
  const qb: Record<string, unknown> = {};
  const chain = (val?: unknown) => () => (val === undefined ? qb : val);
  qb.select = chain();
  qb.addSelect = chain();
  qb.from = chain();
  qb.innerJoin = chain();
  qb.where = chain();
  qb.andWhere = chain();
  qb.orderBy = chain();
  qb.limit = chain();
  qb.getRawMany = jest.fn().mockResolvedValue(rawRows);
  return {
    workspaceId: 1,
    workspaceUuid: 'ws-uuid',
    userId: null,
    dataSource: { createQueryBuilder: () => qb } as unknown as ReportContext['dataSource'],
  };
}

describe('prReviewTimeDefinition', () => {
  it('exposes table-shaped metadata', () => {
    expect(prReviewTimeDefinition.key).toBe('pr-review-time');
    expect(prReviewTimeDefinition.defaultView).toBe('table');
  });

  it('computes percentiles and averages over merge hours', async () => {
    const ctx = makeContext([
      mkRow('a', 4),
      mkRow('b', 12),
      mkRow('c', 24),
      mkRow('d', 48),
      mkRow('e', 96),
    ]);
    const res = await prReviewTimeDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' } },
      ctx,
    );
    expect(res.summary?.merged).toBe(5);
    expect(res.summary?.p50Hours).toBe(24);
    expect(res.summary?.avgHours).toBe(36.8);
  });

  it('clamps negative merge hours to zero', async () => {
    const ctx = makeContext([mkRow('a', -2)]);
    const res = await prReviewTimeDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' } },
      ctx,
    );
    expect(res.summary?.avgHours).toBe(0);
  });
});

function mkRow(uuid: string, mergeHours: number) {
  return {
    uuid,
    taskkey: `TASK-${uuid}`,
    title: `PR ${uuid}`,
    repo: 'flow',
    author: 'alice',
    openedAt: new Date('2026-01-01'),
    mergedAt: new Date('2026-01-02'),
    mergeHours,
  };
}

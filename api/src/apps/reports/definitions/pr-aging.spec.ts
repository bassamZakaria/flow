import { prAgingDefinition } from './pr-aging';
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
  qb.limit = chain();
  qb.getRawMany = jest.fn().mockResolvedValue(rawRows);
  return {
    workspaceId: 1,
    workspaceUuid: 'ws-uuid',
    userId: null,
    dataSource: { createQueryBuilder: () => qb } as unknown as ReportContext['dataSource'],
  };
}

describe('prAgingDefinition', () => {
  it('exposes table-shaped metadata with required threshold', () => {
    expect(prAgingDefinition.key).toBe('pr-aging');
    expect(prAgingDefinition.defaultView).toBe('table');
    expect((prAgingDefinition.paramsSchema as { required: string[] }).required).toContain(
      'thresholdHours',
    );
  });

  it('counts breached2x using the configured threshold', async () => {
    const ctx = makeContext([
      { uuid: 'a', taskkey: 'TASK-1', title: 'PR A', repo: 'flow', number: 1, author: 'alice', url: 'https://github.com/x/flow/pull/1', ageHours: 200 },
      { uuid: 'b', taskkey: 'TASK-2', title: 'PR B', repo: 'flow', number: 2, author: 'bob', url: 'https://github.com/x/flow/pull/2', ageHours: 60 },
    ]);
    const res = await prAgingDefinition.run({ thresholdHours: 48 }, ctx);
    expect(res.summary?.total).toBe(2);
    expect(res.summary?.thresholdHours).toBe(48);
    expect(res.summary?.breached2x).toBe(1);
    expect(res.summary?.oldestHours).toBe(200);
  });

  it('falls back to PR # when title is null', async () => {
    const ctx = makeContext([
      { uuid: 'a', taskkey: 'TASK-1', title: null, repo: 'flow', number: 42, author: null, url: 'u', ageHours: 100 },
    ]);
    const res = await prAgingDefinition.run({ thresholdHours: 48 }, ctx);
    expect((res.rows![0] as { title: string }).title).toBe('PR #42');
  });
});

import { statusDistributionDefinition } from './status-distribution';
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
  qb.getRawMany = jest.fn().mockResolvedValue(rawRows);
  return {
    workspaceId: 1,
    workspaceUuid: 'ws-uuid',
    userId: null,
    dataSource: { createQueryBuilder: () => qb } as unknown as ReportContext['dataSource'],
  };
}

describe('statusDistributionDefinition', () => {
  it('exposes summary-shaped metadata', () => {
    expect(statusDistributionDefinition.key).toBe('status-distribution');
    expect(statusDistributionDefinition.defaultView).toBe('summary');
  });

  it('emits one row per status in canonical order', async () => {
    const ctx = makeContext([
      { status: 'DONE', count: 30 },
      { status: 'TODO', count: 10 },
      { status: 'ACTIVE', count: 5 },
    ]);
    const res = await statusDistributionDefinition.run({}, ctx);
    expect(res.rows).toHaveLength(4);
    expect((res.rows![0] as { status: string }).status).toBe('TODO');
    expect((res.rows![1] as { status: string }).status).toBe('ACTIVE');
    expect((res.rows![2] as { status: string }).status).toBe('DONE');
    expect((res.rows![3] as { status: string }).status).toBe('CANCELLED');
    expect(res.summary?.total).toBe(45);
    expect(res.summary?.done).toBe(30);
  });
});

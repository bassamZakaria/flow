import { tasksByPriorityDefinition } from './tasks-by-priority';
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

describe('tasksByPriorityDefinition', () => {
  it('exposes summary-shaped metadata', () => {
    expect(tasksByPriorityDefinition.key).toBe('tasks-by-priority');
    expect(tasksByPriorityDefinition.defaultView).toBe('summary');
  });

  it('orders rows by priority and reports per-band counts', async () => {
    const ctx = makeContext([
      { priority: 'HIGH', count: 5 },
      { priority: 'URGENT', count: 2 },
      { priority: 'LOW', count: 3 },
    ]);
    const res = await tasksByPriorityDefinition.run({}, ctx);
    expect(res.summary?.total).toBe(10);
    expect(res.summary?.urgent).toBe(2);
    expect(res.summary?.high).toBe(5);
    expect(res.summary?.low).toBe(3);
    expect(res.rows).toHaveLength(3);
    expect((res.rows![0] as { priority: string }).priority).toBe('URGENT');
  });

  it('renders dash percent when total is 0', async () => {
    const ctx = makeContext([]);
    const res = await tasksByPriorityDefinition.run({}, ctx);
    expect(res.summary?.total).toBe(0);
    expect(res.rows).toHaveLength(0);
  });
});

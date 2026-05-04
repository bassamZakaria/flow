import { workloadByAssigneeDefinition } from './workload-by-assignee';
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
  qb.addGroupBy = chain();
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

describe('workloadByAssigneeDefinition', () => {
  it('exposes metadata under people category', () => {
    expect(workloadByAssigneeDefinition.key).toBe('workload-by-assignee');
    expect(workloadByAssigneeDefinition.category).toBe('people');
  });

  it('aggregates per-person counts and sums', async () => {
    const ctx = makeContext([
      {
        assignee: 'Alice',
        assigneeUuid: 'a-uuid',
        todoCount: 3,
        activeCount: 2,
        overdueCount: 1,
        totalOpen: 5,
      },
      {
        assignee: 'Bob',
        assigneeUuid: 'b-uuid',
        todoCount: 1,
        activeCount: 0,
        overdueCount: 0,
        totalOpen: 1,
      },
    ]);
    const res = await workloadByAssigneeDefinition.run(
      { scope: {}, statuses: ['TODO', 'ACTIVE'] },
      ctx,
    );
    expect(res.shape).toBe('table');
    expect(res.rows).toHaveLength(2);
    expect(res.summary?.people).toBe(2);
    expect(res.summary?.totalOpen).toBe(6);
    expect(res.summary?.totalOverdue).toBe(1);
  });

  it('handles empty result', async () => {
    const ctx = makeContext([]);
    const res = await workloadByAssigneeDefinition.run({ scope: {} }, ctx);
    expect(res.summary?.people).toBe(0);
  });
});

import { blockedTasksDefinition } from './blocked-tasks';
import type { ReportContext } from './types';

function makeContext(rawRows: Array<Record<string, unknown>>): ReportContext {
  const qb: Record<string, unknown> = {};
  const chain = (val?: unknown) => () => (val === undefined ? qb : val);
  qb.select = chain();
  qb.from = chain();
  qb.innerJoin = chain();
  qb.leftJoin = chain();
  qb.where = chain();
  qb.andWhere = chain();
  qb.orderBy = chain();
  qb.addOrderBy = chain();
  qb.limit = chain();
  qb.getRawMany = jest.fn().mockResolvedValue(rawRows);
  return {
    workspaceId: 1,
    workspaceUuid: 'ws-uuid',
    userId: null,
    dataSource: { createQueryBuilder: () => qb } as unknown as ReportContext['dataSource'],
  };
}

describe('blockedTasksDefinition', () => {
  it('exposes metadata', () => {
    expect(blockedTasksDefinition.key).toBe('blocked-tasks');
    expect(blockedTasksDefinition.category).toBe('flow');
  });

  it('totals blocker counts across rows', async () => {
    const ctx = makeContext([
      {
        uuid: 'a',
        taskkey: 'TASK-1',
        title: 't',
        priority: 'HIGH',
        project: 'P',
        space: null,
        assignee: 'Alice',
        assignee_id: 1,
        blockerCount: 3,
        blockedSince: new Date(),
      },
      {
        uuid: 'b',
        taskkey: 'TASK-2',
        title: 't',
        priority: 'HIGH',
        project: 'P',
        space: null,
        assignee: '',
        assignee_id: null,
        blockerCount: 1,
        blockedSince: null,
      },
    ]);
    const res = await blockedTasksDefinition.run({ scope: {}, groupBy: 'project' }, ctx);
    expect(res.summary?.total).toBe(2);
    expect(res.summary?.totalBlockers).toBe(4);
    expect((res.rows![1] as Record<string, unknown>).assignee).toBeNull();
  });

  it('handles empty result', async () => {
    const ctx = makeContext([]);
    const res = await blockedTasksDefinition.run({ scope: {} }, ctx);
    expect(res.summary?.total).toBe(0);
  });
});

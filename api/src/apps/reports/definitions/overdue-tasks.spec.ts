import { overdueTasksDefinition } from './overdue-tasks';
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
  qb.limit = chain();
  qb.getRawMany = jest.fn().mockResolvedValue(rawRows);

  return {
    workspaceId: 1,
    workspaceUuid: 'ws-uuid',
    userId: null,
    dataSource: { createQueryBuilder: () => qb } as unknown as ReportContext['dataSource'],
  };
}

describe('overdueTasksDefinition', () => {
  it('exposes the expected metadata and JSON schema', () => {
    expect(overdueTasksDefinition.key).toBe('overdue-tasks');
    expect(overdueTasksDefinition.category).toBe('flow');
    expect(overdueTasksDefinition.defaultView).toBe('table');
    const schema = overdueTasksDefinition.paramsSchema as { properties: Record<string, unknown> };
    expect(Object.keys(schema.properties)).toEqual(
      expect.arrayContaining(['scope', 'priorities', 'assignees', 'groupBy']),
    );
  });

  it('returns rows + summary with breachedWeek tier', async () => {
    const ctx = makeContext([
      {
        uuid: 'a',
        taskkey: 'TASK-1',
        title: 'Old',
        priority: 'HIGH',
        dueDate: new Date(),
        project: 'P1',
        space: 'S1',
        assignee: 'Alice',
        assignee_id: 1,
        overdueHours: 200,
      },
      {
        uuid: 'b',
        taskkey: 'TASK-2',
        title: 'New',
        priority: 'LOW',
        dueDate: new Date(),
        project: 'P1',
        space: 'S1',
        assignee: '',
        assignee_id: null,
        overdueHours: 5,
      },
    ]);

    const res = await overdueTasksDefinition.run(
      { groupBy: 'project', scope: {}, priorities: [], assignees: { includeUnassigned: true } },
      ctx,
    );

    expect(res.shape).toBe('table');
    expect(res.rows).toHaveLength(2);
    expect(res.summary?.total).toBe(2);
    expect(res.summary?.breachedWeek).toBe(1);
    expect(res.summary?.oldestHours).toBe(200);
    expect((res.rows![0] as Record<string, unknown>).assignee).toBe('Alice');
    expect((res.rows![1] as Record<string, unknown>).assignee).toBeNull();
  });

  it('groups by project when groupBy is project', async () => {
    const ctx = makeContext([
      {
        uuid: 'a',
        taskkey: 'TASK-1',
        title: 't',
        priority: 'HIGH',
        dueDate: new Date(),
        project: 'Apollo',
        space: 'S',
        assignee: 'A',
        assignee_id: 1,
        overdueHours: 10,
      },
    ]);

    const res = await overdueTasksDefinition.run(
      { groupBy: 'project', scope: {}, assignees: { includeUnassigned: true } },
      ctx,
    );
    expect((res.rows![0] as Record<string, unknown>)._group).toBe('Apollo');
  });

  it('returns empty result with zero summary when nothing is overdue', async () => {
    const ctx = makeContext([]);
    const res = await overdueTasksDefinition.run(
      { scope: {}, assignees: { includeUnassigned: true } },
      ctx,
    );
    expect(res.rows).toEqual([]);
    expect(res.summary?.total).toBe(0);
    expect(res.summary?.breachedWeek).toBe(0);
  });
});

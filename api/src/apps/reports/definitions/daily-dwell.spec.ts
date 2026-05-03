import { dailyDwellDefinition } from './daily-dwell';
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

describe('dailyDwellDefinition', () => {
  it('exposes the expected metadata and JSON schema', () => {
    expect(dailyDwellDefinition.key).toBe('daily-dwell');
    expect(dailyDwellDefinition.category).toBe('flow');
    expect(dailyDwellDefinition.defaultView).toBe('table');
    const schema = dailyDwellDefinition.paramsSchema as { properties: Record<string, unknown> };
    expect(Object.keys(schema.properties)).toEqual(
      expect.arrayContaining(['thresholdHours', 'scope', 'priorities', 'includeAssigned', 'groupBy']),
    );
    expect(dailyDwellDefinition.defaultParams.thresholdHours).toBe(24);
  });

  it('returns a table-shaped result with summary stats and tier counts', async () => {
    const ctx = makeContext([
      // 100h dwell — beyond 2× threshold (24h)
      {
        uuid: 'a',
        taskkey: 'TASK-1',
        title: 'Old',
        priority: 'HIGH',
        createdAt: new Date(),
        project: 'P1',
        space: 'S1',
        space_uuid: 'space-1',
        project_uuid: 'p-1',
        assignee: null,
        assignee_id: null,
        dwellHours: 100,
      },
      // 30h dwell — beyond 1× but under 2×
      {
        uuid: 'b',
        taskkey: 'TASK-2',
        title: 'Medium',
        priority: 'MEDIUM',
        createdAt: new Date(),
        project: 'P1',
        space: 'S1',
        space_uuid: 'space-1',
        project_uuid: 'p-1',
        assignee: null,
        assignee_id: null,
        dwellHours: 30,
      },
    ]);

    const res = await dailyDwellDefinition.run(
      { thresholdHours: 24, includeAssigned: false, groupBy: 'project', scope: {} },
      ctx,
    );

    expect(res.shape).toBe('table');
    expect(res.rows).toHaveLength(2);
    expect(res.summary?.total).toBe(2);
    expect(res.summary?.thresholdHours).toBe(24);
    expect(res.summary?.breached1x).toBe(1);
    expect(res.summary?.breached2x).toBe(1);
    expect(res.summary?.oldestHours).toBe(100);
    // Median of [30, 100] is 65
    expect(res.summary?.medianHours).toBe(65);
  });

  it('produces a _group field on rows when groupBy is set', async () => {
    const ctx = makeContext([
      {
        uuid: 'a',
        taskkey: 'TASK-1',
        title: 't',
        priority: 'HIGH',
        createdAt: new Date(),
        project: 'Apollo',
        space: 'Space',
        space_uuid: 'sp',
        project_uuid: 'pj',
        assignee: null,
        assignee_id: null,
        dwellHours: 50,
      },
    ]);

    const res = await dailyDwellDefinition.run(
      { thresholdHours: 24, groupBy: 'project', scope: {} },
      ctx,
    );

    expect((res.rows![0] as Record<string, unknown>)._group).toBe('Apollo');
  });

  it('omits _group when groupBy is none', async () => {
    const ctx = makeContext([
      {
        uuid: 'a',
        taskkey: 'TASK-1',
        title: 't',
        priority: 'HIGH',
        createdAt: new Date(),
        project: 'Apollo',
        space: null,
        space_uuid: null,
        project_uuid: 'pj',
        assignee: null,
        assignee_id: null,
        dwellHours: 50,
      },
    ]);

    const res = await dailyDwellDefinition.run(
      { thresholdHours: 24, groupBy: 'none', scope: {} },
      ctx,
    );

    expect((res.rows![0] as Record<string, unknown>)._group).toBeUndefined();
  });

  it('returns empty rows + zeroed summary when nothing is dwelling', async () => {
    const ctx = makeContext([]);
    const res = await dailyDwellDefinition.run(
      { thresholdHours: 24, scope: {} },
      ctx,
    );
    expect(res.rows).toEqual([]);
    expect(res.summary?.total).toBe(0);
    expect(res.summary?.oldestHours).toBe(0);
    expect(res.summary?.breached1x).toBe(0);
    expect(res.summary?.breached2x).toBe(0);
  });
});

import { agingWipDefinition } from './aging-wip';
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

describe('agingWipDefinition', () => {
  it('exposes the expected metadata', () => {
    expect(agingWipDefinition.key).toBe('aging-wip');
    expect(agingWipDefinition.category).toBe('flow');
    expect(agingWipDefinition.defaultParams.thresholdHours).toBe(48);
  });

  it('classifies rows into 1× and 2× tier breaches', async () => {
    const ctx = makeContext([
      {
        uuid: 'a',
        taskkey: 'TASK-1',
        title: 'Old',
        priority: 'HIGH',
        updatedAt: new Date(),
        project: 'P',
        space: null,
        assignee: 'Alice',
        assignee_id: 1,
        ageHours: 200, // 200 / 48 > 2x
      },
      {
        uuid: 'b',
        taskkey: 'TASK-2',
        title: 'Mid',
        priority: 'LOW',
        updatedAt: new Date(),
        project: 'P',
        space: null,
        assignee: '',
        assignee_id: null,
        ageHours: 60, // 1x but < 2x (96)
      },
    ]);

    const res = await agingWipDefinition.run(
      { thresholdHours: 48, scope: {}, groupBy: 'assignee', assignees: { includeUnassigned: true } },
      ctx,
    );
    expect(res.summary?.breached1x).toBe(1);
    expect(res.summary?.breached2x).toBe(1);
    expect(res.summary?.oldestHours).toBe(200);
  });

  it('returns empty result with zero summary when nothing is aging', async () => {
    const ctx = makeContext([]);
    const res = await agingWipDefinition.run(
      { thresholdHours: 48, scope: {}, assignees: { includeUnassigned: true } },
      ctx,
    );
    expect(res.rows).toEqual([]);
    expect(res.summary?.total).toBe(0);
  });
});

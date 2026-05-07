import { cycleTimeDefinition } from './cycle-time';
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

describe('cycleTimeDefinition', () => {
  it('exposes table-shaped metadata', () => {
    expect(cycleTimeDefinition.key).toBe('cycle-time');
    expect(cycleTimeDefinition.defaultView).toBe('table');
    expect(cycleTimeDefinition.category).toBe('cycle');
  });

  it('computes p50 / p75 / p95 percentiles from cycle hours', async () => {
    const ctx = makeContext([
      mkRow('TASK-1', 4),
      mkRow('TASK-2', 8),
      mkRow('TASK-3', 12),
      mkRow('TASK-4', 24),
      mkRow('TASK-5', 100),
    ]);
    const res = await cycleTimeDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' } },
      ctx,
    );
    expect(res.shape).toBe('table');
    expect(res.summary?.completed).toBe(5);
    expect(res.summary?.p50Hours).toBe(12);
    expect(Number(res.summary?.p95Hours)).toBeGreaterThan(50);
  });

  it('clamps negative cycle hours to zero', async () => {
    const ctx = makeContext([mkRow('TASK-1', -3.5)]);
    const res = await cycleTimeDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' } },
      ctx,
    );
    expect(res.summary?.avgHours).toBe(0);
  });

  it('returns empty summary when no completed tasks', async () => {
    const ctx = makeContext([]);
    const res = await cycleTimeDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' } },
      ctx,
    );
    expect(res.summary?.completed).toBe(0);
    expect(res.summary?.p50Hours).toBe(0);
  });
});

function mkRow(taskkey: string, cycleHours: number) {
  return {
    uuid: `uuid-${taskkey}`,
    taskkey,
    title: `Title ${taskkey}`,
    project: 'Apollo',
    assignee: 'Alice',
    startedAt: new Date('2026-01-01'),
    completedAt: new Date('2026-01-02'),
    cycleHours,
  };
}

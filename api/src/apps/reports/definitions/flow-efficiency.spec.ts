import { flowEfficiencyDefinition } from './flow-efficiency';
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

describe('flowEfficiencyDefinition', () => {
  it('exposes table-shaped metadata', () => {
    expect(flowEfficiencyDefinition.key).toBe('flow-efficiency');
    expect(flowEfficiencyDefinition.defaultView).toBe('table');
  });

  it('computes per-row efficiency clamped to 100%', async () => {
    const ctx = makeContext([
      mkRow('a', 100, 25), // 25%
      mkRow('b', 10, 12), // 100% (clamped)
      mkRow('c', 0, 0), // dash
    ]);
    const res = await flowEfficiencyDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' } },
      ctx,
    );
    expect((res.rows![0] as { efficiencyPct: string }).efficiencyPct).toBe('25%');
    expect((res.rows![1] as { efficiencyPct: string }).efficiencyPct).toBe('100%');
    expect((res.rows![2] as { efficiencyPct: string }).efficiencyPct).toBe('—');
  });

  it('summarises overall efficiency across rows', async () => {
    const ctx = makeContext([mkRow('a', 100, 25), mkRow('b', 100, 75)]);
    const res = await flowEfficiencyDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' } },
      ctx,
    );
    // cycle 200h, active 100h → 50%
    expect(res.summary?.overallEfficiency).toBe('50%');
    expect(res.summary?.tasksWithLoggedTime).toBe(2);
  });
});

function mkRow(uuid: string, cycleHours: number, activeHours: number) {
  return {
    uuid,
    taskkey: `TASK-${uuid}`,
    title: `T ${uuid}`,
    project: 'Apollo',
    cycleHours,
    activeHours,
  };
}

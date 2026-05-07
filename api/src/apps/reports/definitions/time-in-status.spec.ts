import { timeInStatusDefinition } from './time-in-status';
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
  qb.getRawMany = jest.fn().mockResolvedValue(rawRows);
  return {
    workspaceId: 1,
    workspaceUuid: 'ws-uuid',
    userId: null,
    dataSource: { createQueryBuilder: () => qb } as unknown as ReportContext['dataSource'],
  };
}

describe('timeInStatusDefinition', () => {
  it('exposes table-shaped metadata', () => {
    expect(timeInStatusDefinition.key).toBe('time-in-status');
    expect(timeInStatusDefinition.defaultView).toBe('table');
  });

  it('converts minutes to hours and surfaces the slowest step', async () => {
    const ctx = makeContext([
      {
        stepName: 'PR Review',
        phaseName: 'Development',
        visits: 12,
        avgMinutes: 720,
        medianMinutes: 600,
        maxMinutes: 2400,
      },
      {
        stepName: 'Design',
        phaseName: 'Design',
        visits: 5,
        avgMinutes: 240,
        medianMinutes: 120,
        maxMinutes: 600,
      },
    ]);
    const res = await timeInStatusDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' } },
      ctx,
    );
    expect(res.rows).toHaveLength(2);
    expect((res.rows![0] as { avgHours: number }).avgHours).toBe(12);
    expect(res.summary?.slowestStep).toBe('PR Review');
    expect(res.summary?.totalTransitions).toBe(17);
  });

  it('handles empty data gracefully', async () => {
    const ctx = makeContext([]);
    const res = await timeInStatusDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' } },
      ctx,
    );
    expect(res.summary?.steps).toBe(0);
    expect(res.summary?.slowestStep).toBe('—');
  });
});

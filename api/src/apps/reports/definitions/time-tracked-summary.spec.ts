import { timeTrackedSummaryDefinition } from './time-tracked-summary';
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

describe('timeTrackedSummaryDefinition', () => {
  it('exposes table-shaped metadata', () => {
    expect(timeTrackedSummaryDefinition.key).toBe('time-tracked-summary');
    expect(timeTrackedSummaryDefinition.defaultView).toBe('table');
  });

  it('converts minutes to hours and surfaces totals', async () => {
    const ctx = makeContext([
      { groupKey: 'uuid-a', groupLabel: 'Alice', minutes: 240, entries: 4, contributors: 1 },
      { groupKey: 'uuid-b', groupLabel: 'Bob', minutes: 90, entries: 2, contributors: 1 },
    ]);
    const res = await timeTrackedSummaryDefinition.run(
      { dateRange: { from: '2026-05-01', to: '2026-05-07' }, groupBy: 'user' },
      ctx,
    );
    expect((res.rows![0] as { hours: number }).hours).toBe(4);
    expect((res.rows![1] as { hours: number }).hours).toBe(1.5);
    expect(res.summary?.totalHours).toBe(5.5);
    expect(res.summary?.totalEntries).toBe(6);
    expect(res.summary?.groups).toBe(2);
  });

  it('chooses the correct first column label per groupBy', async () => {
    const ctx = makeContext([]);
    const res = await timeTrackedSummaryDefinition.run(
      { dateRange: { from: '2026-05-01', to: '2026-05-07' }, groupBy: 'project' },
      ctx,
    );
    expect(res.columns![0].label).toBe('Project');
  });
});

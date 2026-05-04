import { throughputDefinition } from './throughput';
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

describe('throughputDefinition', () => {
  it('exposes series-shaped metadata', () => {
    expect(throughputDefinition.key).toBe('throughput');
    expect(throughputDefinition.defaultView).toBe('series');
  });

  it('builds a single Completed series when groupBy is none', async () => {
    const ctx = makeContext([
      { bucket: new Date('2026-01-01'), count: 4 },
      { bucket: new Date('2026-01-08'), count: 7 },
    ]);
    const res = await throughputDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' }, granularity: 'week', scope: {}, groupBy: 'none', assignees: { includeUnassigned: false } },
      ctx,
    );
    expect(res.shape).toBe('series');
    expect(res.series).toHaveLength(1);
    expect(res.series![0].name).toBe('Completed');
    expect(res.series![0].points).toHaveLength(2);
    expect(res.summary?.total).toBe(11);
    expect(res.summary?.buckets).toBe(2);
  });

  it('splits into multiple series when groupBy is project', async () => {
    const ctx = makeContext([
      { bucket: new Date('2026-01-01'), count: 3, group_label: 'Apollo' },
      { bucket: new Date('2026-01-01'), count: 2, group_label: 'Beacon' },
      { bucket: new Date('2026-01-08'), count: 5, group_label: 'Apollo' },
    ]);
    const res = await throughputDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' }, granularity: 'week', scope: {}, groupBy: 'project', assignees: { includeUnassigned: false } },
      ctx,
    );
    expect(res.series).toHaveLength(2);
    const apollo = res.series!.find((s) => s.name === 'Apollo')!;
    expect(apollo.points).toHaveLength(2);
  });

  it('handles empty result', async () => {
    const ctx = makeContext([]);
    const res = await throughputDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' }, scope: {}, groupBy: 'none', assignees: { includeUnassigned: false } },
      ctx,
    );
    expect(res.summary?.total).toBe(0);
    expect(res.summary?.buckets).toBe(0);
  });
});

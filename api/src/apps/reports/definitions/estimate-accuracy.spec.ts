import { estimateAccuracyDefinition } from './estimate-accuracy';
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

describe('estimateAccuracyDefinition', () => {
  it('exposes table-shaped metadata', () => {
    expect(estimateAccuracyDefinition.key).toBe('estimate-accuracy');
    expect(estimateAccuracyDefinition.defaultView).toBe('table');
  });

  it('classifies tasks into Under / On track / Over verdicts', async () => {
    const ctx = makeContext([
      mkRow('a', 240, 120), // 50% → Under
      mkRow('b', 240, 240), // 100% → On track
      mkRow('c', 240, 360), // 150% → Over
    ]);
    const res = await estimateAccuracyDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' } },
      ctx,
    );
    expect((res.rows![0] as { verdict: string }).verdict).toBe('Under');
    expect((res.rows![1] as { verdict: string }).verdict).toBe('On track');
    expect((res.rows![2] as { verdict: string }).verdict).toBe('Over');
    expect(res.summary?.under).toBe(1);
    expect(res.summary?.onTrack).toBe(1);
    expect(res.summary?.over).toBe(1);
    // avg ratio = (0.5 + 1.0 + 1.5)/3 = 1.0 → 100%
    expect(res.summary?.avgRatio).toBe('100%');
  });

  it('handles empty data', async () => {
    const ctx = makeContext([]);
    const res = await estimateAccuracyDefinition.run(
      { dateRange: { from: '2026-01-01', to: '2026-01-31' } },
      ctx,
    );
    expect(res.summary?.completed).toBe(0);
    expect(res.summary?.avgRatio).toBe('—');
  });
});

function mkRow(uuid: string, estMinutes: number, actualMinutes: number) {
  return {
    uuid,
    taskkey: `TASK-${uuid}`,
    title: `T ${uuid}`,
    project: 'Apollo',
    assignee: 'Alice',
    estMinutes,
    actualMinutes,
  };
}

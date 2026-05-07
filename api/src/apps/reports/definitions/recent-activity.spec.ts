import { recentActivityDefinition } from './recent-activity';
import type { ReportContext } from './types';

function makeContext(rawRows: Array<Record<string, unknown>>): ReportContext {
  const qb: Record<string, unknown> = {};
  const chain = (val?: unknown) => () => (val === undefined ? qb : val);
  qb.select = chain();
  qb.from = chain();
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

describe('recentActivityDefinition', () => {
  it('exposes table-shaped metadata', () => {
    expect(recentActivityDefinition.key).toBe('recent-activity');
    expect(recentActivityDefinition.defaultView).toBe('table');
  });

  it('rolls events into actor + topAction summary', async () => {
    const ctx = makeContext([
      mkRow('1', 'Alice', 'STATUS_CHANGED'),
      mkRow('2', 'Alice', 'STATUS_CHANGED'),
      mkRow('3', 'Bob', 'COMMENTED'),
    ]);
    const res = await recentActivityDefinition.run(
      { dateRange: { from: '2026-05-01', to: '2026-05-07' } },
      ctx,
    );
    expect(res.summary?.events).toBe(3);
    expect(res.summary?.distinctActors).toBe(2);
    expect(res.summary?.topAction).toBe('STATUS_CHANGED');
  });

  it('handles empty results', async () => {
    const ctx = makeContext([]);
    const res = await recentActivityDefinition.run(
      { dateRange: { from: '2026-05-01', to: '2026-05-07' } },
      ctx,
    );
    expect(res.summary?.events).toBe(0);
    expect(res.summary?.topAction).toBe('—');
  });
});

function mkRow(uuid: string, actor: string, action: string) {
  return {
    uuid,
    occurredAt: new Date('2026-05-05T12:00:00Z'),
    actor,
    action,
    entityType: 'task',
    entityId: 42,
    oldValue: 'TODO',
    newValue: 'ACTIVE',
  };
}

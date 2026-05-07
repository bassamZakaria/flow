import { standupDigestDefinition } from './standup-digest';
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
  qb.setParameter = chain();
  qb.getRawMany = jest.fn().mockResolvedValue(rawRows);
  return {
    workspaceId: 1,
    workspaceUuid: 'ws-uuid',
    userId: null,
    dataSource: { createQueryBuilder: () => qb } as unknown as ReportContext['dataSource'],
  };
}

describe('standupDigestDefinition', () => {
  it('exposes table-shaped metadata', () => {
    expect(standupDigestDefinition.key).toBe('standup-digest');
    expect(standupDigestDefinition.defaultView).toBe('table');
    expect(standupDigestDefinition.category).toBe('people');
  });

  it('rolls per-member counters into a summary', async () => {
    const ctx = makeContext([
      {
        assignee: 'Alice',
        assigneeUuid: 'uuid-a',
        yesterdayDone: 2,
        inProgress: 3,
        dueToday: 1,
        overdue: 0,
        totalOpen: 5,
      },
      {
        assignee: 'Bob',
        assigneeUuid: 'uuid-b',
        yesterdayDone: 1,
        inProgress: 1,
        dueToday: 2,
        overdue: 4,
        totalOpen: 7,
      },
    ]);
    const res = await standupDigestDefinition.run({ date: '2026-05-07' }, ctx);
    expect(res.rows).toHaveLength(2);
    expect(res.summary?.members).toBe(2);
    expect(res.summary?.totalYesterdayDone).toBe(3);
    expect(res.summary?.totalDueToday).toBe(3);
    expect(res.summary?.totalOverdue).toBe(4);
    expect(res.summary?.date).toBe('2026-05-07');
  });

  it('drops rows with empty assignee names', async () => {
    const ctx = makeContext([
      {
        assignee: '',
        assigneeUuid: null,
        yesterdayDone: 0,
        inProgress: 0,
        dueToday: 0,
        overdue: 0,
        totalOpen: 0,
      },
    ]);
    const res = await standupDigestDefinition.run({ date: '2026-05-07' }, ctx);
    expect(res.rows).toHaveLength(0);
    expect(res.summary?.members).toBe(0);
  });
});

import { TaskOverallStatus } from '@/common/enums/domain.enums';
import { SCOPE_FRAGMENT, ScopeParams } from './shared/param-fragments';
import type { ReportColumn, ReportDefinition, ReportResult } from './types';

export interface StandupDigestParams extends Record<string, unknown> {
  date?: string;
  scope?: ScopeParams;
  userUuids?: string[];
}

const COLUMNS: ReportColumn[] = [
  { key: 'assignee', label: 'Member', type: 'user' },
  { key: 'yesterdayDone', label: 'Yesterday: done', type: 'number' },
  { key: 'inProgress', label: 'In progress', type: 'number' },
  { key: 'dueToday', label: 'Due today', type: 'number' },
  { key: 'overdue', label: 'Overdue', type: 'number' },
  { key: 'totalOpen', label: 'Total open', type: 'number' },
];

interface Row {
  assignee: string;
  assigneeUuid: string | null;
  yesterdayDone: number;
  inProgress: number;
  dueToday: number;
  overdue: number;
  totalOpen: number;
}

export const standupDigestDefinition: ReportDefinition<StandupDigestParams> = {
  key: 'standup-digest',
  name: 'Standup Digest',
  description:
    'Per-member snapshot for daily standups: what was completed yesterday, what is in flight, what is due today, and what is overdue.',
  category: 'people',
  defaultView: 'table',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      date: { type: 'string', format: 'date' },
      scope: SCOPE_FRAGMENT,
      userUuids: { type: 'array', items: { type: 'string', format: 'uuid' }, default: [] },
    },
  },
  defaultParams: {
    date: new Date().toISOString().slice(0, 10),
    scope: { spaceUuids: [], projectUuids: [] },
    userUuids: [],
  },

  async run(params, ctx): Promise<ReportResult> {
    const date = params.date ?? new Date().toISOString().slice(0, 10);
    const spaceUuids = params.scope?.spaceUuids ?? [];
    const projectUuids = params.scope?.projectUuids ?? [];
    const userUuids = params.userUuids ?? [];

    const qb = ctx.dataSource
      .createQueryBuilder()
      .from('task', 't')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .leftJoin('space', 's', 's.id = p.space_id')
      .leftJoin('user', 'u', 'u.id = t.assignee_id')
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere('t.assignee_id IS NOT NULL');

    if (spaceUuids.length > 0) qb.andWhere('s.uuid IN (:...spaceUuids)', { spaceUuids });
    if (projectUuids.length > 0) qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });
    if (userUuids.length > 0) qb.andWhere('u.uuid IN (:...userUuids)', { userUuids });

    qb.setParameter('refDate', date);

    qb.select(`TRIM(CONCAT(u.first_name, ' ', u.last_name))`, 'assignee')
      .addSelect('u.uuid', 'assigneeUuid')
      .addSelect(
        `SUM(CASE WHEN t.overall_status = '${TaskOverallStatus.Done}' AND COALESCE(t.deployed_at, t.updated_at)::date = (:refDate::date - INTERVAL '1 day') THEN 1 ELSE 0 END)::int`,
        'yesterdayDone',
      )
      .addSelect(
        `SUM(CASE WHEN t.overall_status = '${TaskOverallStatus.Active}' THEN 1 ELSE 0 END)::int`,
        'inProgress',
      )
      .addSelect(
        `SUM(CASE WHEN t.due_date::date = :refDate::date AND t.overall_status NOT IN ('${TaskOverallStatus.Done}', '${TaskOverallStatus.Cancelled}') THEN 1 ELSE 0 END)::int`,
        'dueToday',
      )
      .addSelect(
        `SUM(CASE WHEN t.due_date IS NOT NULL AND t.due_date::date < :refDate::date AND t.overall_status NOT IN ('${TaskOverallStatus.Done}', '${TaskOverallStatus.Cancelled}') THEN 1 ELSE 0 END)::int`,
        'overdue',
      )
      .addSelect(
        `SUM(CASE WHEN t.overall_status NOT IN ('${TaskOverallStatus.Done}', '${TaskOverallStatus.Cancelled}') THEN 1 ELSE 0 END)::int`,
        'totalOpen',
      )
      .groupBy(`TRIM(CONCAT(u.first_name, ' ', u.last_name))`)
      .addGroupBy('u.uuid')
      .orderBy('"totalOpen"', 'DESC')
      .limit(500);

    const rawRows = await qb.getRawMany<{
      assignee: string;
      assigneeUuid: string | null;
      yesterdayDone: number;
      inProgress: number;
      dueToday: number;
      overdue: number;
      totalOpen: number;
    }>();

    const rows: Row[] = rawRows
      .filter((r) => r.assignee && r.assignee.length > 0)
      .map((r) => ({
        assignee: r.assignee,
        assigneeUuid: r.assigneeUuid,
        yesterdayDone: Number(r.yesterdayDone),
        inProgress: Number(r.inProgress),
        dueToday: Number(r.dueToday),
        overdue: Number(r.overdue),
        totalOpen: Number(r.totalOpen),
      }));

    return {
      key: 'standup-digest',
      generatedAt: new Date().toISOString(),
      params: { ...params, date },
      shape: 'table',
      columns: COLUMNS,
      rows: rows as unknown as Array<Record<string, unknown>>,
      summary: {
        date,
        members: rows.length,
        totalYesterdayDone: rows.reduce((s, r) => s + r.yesterdayDone, 0),
        totalDueToday: rows.reduce((s, r) => s + r.dueToday, 0),
        totalOverdue: rows.reduce((s, r) => s + r.overdue, 0),
      },
      meta: {
        totalCount: rows.length,
        durationMs: 0,
      },
    };
  },
};

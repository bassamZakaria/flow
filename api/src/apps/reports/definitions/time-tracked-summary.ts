import {
  DATE_RANGE_FRAGMENT,
  DateRangeParams,
  SCOPE_FRAGMENT,
  ScopeParams,
} from './shared/param-fragments';
import type { ReportColumn, ReportDefinition, ReportResult } from './types';

export interface TimeTrackedSummaryParams extends Record<string, unknown> {
  dateRange: DateRangeParams;
  scope?: ScopeParams;
  userUuids?: string[];
  groupBy?: 'user' | 'project' | 'category' | 'task';
}

interface Row {
  groupKey: string;
  groupLabel: string;
  hours: number;
  entries: number;
  contributors: number;
}

export const timeTrackedSummaryDefinition: ReportDefinition<TimeTrackedSummaryParams> = {
  key: 'time-tracked-summary',
  name: 'Time Tracked Summary',
  description:
    'Hours logged in the date range, grouped by user, project, category, or task. The default groups by user so leads can see effort distribution at a glance.',
  category: 'people',
  defaultView: 'table',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['dateRange'],
    properties: {
      dateRange: DATE_RANGE_FRAGMENT,
      scope: SCOPE_FRAGMENT,
      userUuids: { type: 'array', items: { type: 'string', format: 'uuid' }, default: [] },
      groupBy: {
        enum: ['user', 'project', 'category', 'task'],
        default: 'user',
      },
    },
  },
  defaultParams: {
    dateRange: { from: defaultFromDate(), to: defaultToDate() },
    scope: { spaceUuids: [], projectUuids: [] },
    userUuids: [],
    groupBy: 'user',
  },

  async run(params, ctx): Promise<ReportResult> {
    const from = params.dateRange.from;
    const to = params.dateRange.to;
    const spaceUuids = params.scope?.spaceUuids ?? [];
    const projectUuids = params.scope?.projectUuids ?? [];
    const userUuids = params.userUuids ?? [];
    const groupBy = params.groupBy ?? 'user';

    const qb = ctx.dataSource
      .createQueryBuilder()
      .from('time_entry', 'te')
      .innerJoin('task', 't', 't.id = te.task_id')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .leftJoin('space', 's', 's.id = p.space_id')
      .leftJoin('user', 'u', 'u.id = te.user_id')
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere('te.duration_minutes IS NOT NULL')
      .andWhere('te.duration_minutes > 0')
      .andWhere('te.start_time >= :from::date', { from })
      .andWhere(`te.start_time < (:to::date + INTERVAL '1 day')`, { to });

    if (spaceUuids.length > 0) qb.andWhere('s.uuid IN (:...spaceUuids)', { spaceUuids });
    if (projectUuids.length > 0) qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });
    if (userUuids.length > 0) qb.andWhere('u.uuid IN (:...userUuids)', { userUuids });

    let groupExpr = '';
    let groupKeyCol = '';
    switch (groupBy) {
      case 'project':
        groupExpr = 'p.uuid';
        groupKeyCol = 'p.name';
        break;
      case 'category':
        groupExpr = `COALESCE(te.category, '— Uncategorised —')`;
        groupKeyCol = `COALESCE(te.category, '— Uncategorised —')`;
        break;
      case 'task':
        groupExpr = 't.uuid';
        groupKeyCol = `'TASK-' || t.task_number || ' ' || t.title`;
        break;
      case 'user':
      default:
        groupExpr = 'u.uuid';
        groupKeyCol = `COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), '— Unknown —')`;
        break;
    }

    qb.select(groupExpr, 'groupKey')
      .addSelect(groupKeyCol, 'groupLabel')
      .addSelect('SUM(te.duration_minutes)::int', 'minutes')
      .addSelect('COUNT(*)::int', 'entries')
      .addSelect('COUNT(DISTINCT te.user_id)::int', 'contributors')
      .groupBy('"groupKey"')
      .addGroupBy('"groupLabel"')
      .orderBy('minutes', 'DESC')
      .limit(500);

    const rawRows = await qb.getRawMany<{
      groupKey: string | null;
      groupLabel: string;
      minutes: number;
      entries: number;
      contributors: number;
    }>();

    const rows: Row[] = rawRows.map((r) => ({
      groupKey: r.groupKey ?? '—',
      groupLabel: r.groupLabel ?? '—',
      hours: round1(Number(r.minutes) / 60),
      entries: Number(r.entries),
      contributors: Number(r.contributors),
    }));

    const totalHours = rows.reduce((s, r) => s + r.hours, 0);
    const totalEntries = rows.reduce((s, r) => s + r.entries, 0);

    return {
      key: 'time-tracked-summary',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'table',
      columns: columnsFor(groupBy),
      rows: rows as unknown as Array<Record<string, unknown>>,
      summary: {
        groupBy,
        totalHours: round1(totalHours),
        totalEntries,
        groups: rows.length,
      },
      meta: {
        totalCount: rows.length,
        durationMs: 0,
        truncated: rows.length === 500,
      },
    };
  },
};

function columnsFor(groupBy: TimeTrackedSummaryParams['groupBy']): ReportColumn[] {
  const label =
    groupBy === 'project'
      ? 'Project'
      : groupBy === 'category'
      ? 'Category'
      : groupBy === 'task'
      ? 'Task'
      : 'User';
  return [
    { key: 'groupLabel', label, type: 'string' },
    { key: 'hours', label: 'Hours', type: 'duration' },
    { key: 'entries', label: 'Entries', type: 'number' },
    { key: 'contributors', label: 'Contributors', type: 'number' },
  ];
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function defaultFromDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 14);
  return d.toISOString().slice(0, 10);
}

function defaultToDate(): string {
  return new Date().toISOString().slice(0, 10);
}

import { TaskOverallStatus } from '@/common/enums/domain.enums';
import {
  ASSIGNEE_FILTER_FRAGMENT,
  AssigneeFilterParams,
  DATE_RANGE_FRAGMENT,
  DateRangeParams,
  GRANULARITY_FRAGMENT,
  GranularityParams,
  SCOPE_FRAGMENT,
  ScopeParams,
} from './shared/param-fragments';
import type { ReportDefinition, ReportResult, ReportSeries, ReportSeriesPoint } from './types';

export interface ThroughputParams extends Record<string, unknown> {
  dateRange: DateRangeParams;
  granularity?: GranularityParams;
  scope?: ScopeParams;
  assignees?: AssigneeFilterParams;
  groupBy?: 'none' | 'project' | 'assignee';
}

export const throughputDefinition: ReportDefinition<ThroughputParams> = {
  key: 'throughput',
  name: 'Throughput',
  description:
    'Tasks completed per period. Squad leaders read it to spot capacity dips; CEOs/CTOs read it to see delivery cadence.',
  category: 'flow',
  defaultView: 'series',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['dateRange'],
    properties: {
      dateRange: DATE_RANGE_FRAGMENT,
      granularity: GRANULARITY_FRAGMENT,
      scope: SCOPE_FRAGMENT,
      assignees: ASSIGNEE_FILTER_FRAGMENT,
      groupBy: {
        enum: ['none', 'project', 'assignee'],
        default: 'none',
      },
    },
  },
  defaultParams: {
    dateRange: { from: defaultFromDate(), to: defaultToDate() },
    granularity: 'week',
    scope: { spaceUuids: [], projectUuids: [] },
    assignees: { assigneeUuids: [], includeUnassigned: false },
    groupBy: 'none',
  },

  async run(params, ctx): Promise<ReportResult> {
    const granularity = params.granularity ?? 'week';
    const trunc = truncFor(granularity);
    const from = params.dateRange.from;
    const to = params.dateRange.to;
    const spaceUuids = params.scope?.spaceUuids ?? [];
    const projectUuids = params.scope?.projectUuids ?? [];
    const assigneeUuids = params.assignees?.assigneeUuids ?? [];
    const includeUnassigned = params.assignees?.includeUnassigned ?? false;
    const groupBy = params.groupBy ?? 'none';

    const qb = ctx.dataSource
      .createQueryBuilder()
      .from('task', 't')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .leftJoin('space', 's', 's.id = p.space_id')
      .leftJoin('"user"', 'u', 'u.id = t.assignee_id')
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('t.overall_status = :done', { done: TaskOverallStatus.Done })
      .andWhere(`COALESCE(t.deployed_at, t.updated_at) >= :from::date`, { from })
      .andWhere(`COALESCE(t.deployed_at, t.updated_at) < (:to::date + INTERVAL '1 day')`, { to });

    if (spaceUuids.length > 0) qb.andWhere('s.uuid IN (:...spaceUuids)', { spaceUuids });
    if (projectUuids.length > 0) qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });
    if (assigneeUuids.length > 0 && includeUnassigned) {
      qb.andWhere('(u.uuid IN (:...assigneeUuids) OR t.assignee_id IS NULL)', { assigneeUuids });
    } else if (assigneeUuids.length > 0) {
      qb.andWhere('u.uuid IN (:...assigneeUuids)', { assigneeUuids });
    } else if (!includeUnassigned) {
      qb.andWhere('t.assignee_id IS NOT NULL');
    }

    qb.select(
      `date_trunc('${trunc}', COALESCE(t.deployed_at, t.updated_at))::date`,
      'bucket',
    ).addSelect('COUNT(*)::int', 'count');

    if (groupBy === 'project') {
      qb.addSelect('p.name', 'group_label');
      qb.groupBy('bucket').addGroupBy('p.name');
    } else if (groupBy === 'assignee') {
      qb.addSelect(
        `COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), '— Unassigned —')`,
        'group_label',
      );
      qb.groupBy('bucket').addGroupBy('group_label');
    } else {
      qb.groupBy('bucket');
    }

    qb.orderBy('bucket', 'ASC');

    const rows = await qb.getRawMany<{
      bucket: Date;
      count: number;
      group_label?: string;
    }>();

    const series = buildSeries(rows, groupBy);
    const total = rows.reduce((s, r) => s + Number(r.count), 0);
    const buckets = new Set(rows.map((r) => toIsoDate(r.bucket)));
    const avg = buckets.size === 0 ? 0 : total / buckets.size;

    return {
      key: 'throughput',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'series',
      series,
      summary: {
        total,
        buckets: buckets.size,
        avgPerBucket: Math.round(avg * 10) / 10,
      },
      meta: {
        totalCount: rows.length,
        durationMs: 0,
      },
    };
  },
};

function buildSeries(
  rows: Array<{ bucket: Date; count: number; group_label?: string }>,
  groupBy: ThroughputParams['groupBy'],
): ReportSeries[] {
  if (groupBy === 'none' || !groupBy) {
    return [
      {
        name: 'Completed',
        points: rows.map((r) => ({ x: toIsoDate(r.bucket), y: Number(r.count) })),
      },
    ];
  }
  const map = new Map<string, ReportSeriesPoint[]>();
  for (const r of rows) {
    const key = r.group_label ?? '—';
    const arr = map.get(key) ?? [];
    arr.push({ x: toIsoDate(r.bucket), y: Number(r.count) });
    map.set(key, arr);
  }
  return Array.from(map.entries()).map(([name, points]) => ({ name, points }));
}

function truncFor(g: GranularityParams): string {
  switch (g) {
    case 'week':
      return 'week';
    case 'month':
      return 'month';
    default:
      return 'day';
  }
}

function toIsoDate(d: Date | string): string {
  return new Date(d).toISOString().slice(0, 10);
}

function defaultFromDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 90);
  return d.toISOString().slice(0, 10);
}

function defaultToDate(): string {
  return new Date().toISOString().slice(0, 10);
}

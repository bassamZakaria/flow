import { TaskOverallStatus } from '@/common/enums/domain.enums';
import {
  DATE_RANGE_FRAGMENT,
  DateRangeParams,
  GRANULARITY_FRAGMENT,
  GranularityParams,
  SCOPE_FRAGMENT,
  ScopeParams,
} from './shared/param-fragments';
import type { ReportDefinition, ReportResult, ReportSeriesPoint } from './types';

export interface BurnupParams extends Record<string, unknown> {
  dateRange: DateRangeParams;
  granularity?: GranularityParams;
  scope?: ScopeParams;
}

export const burnupDefinition: ReportDefinition<BurnupParams> = {
  key: 'burnup',
  name: 'Burnup',
  description:
    'Cumulative scope and cumulative completed tasks over time. The gap is what is still open; widening scope reveals scope creep.',
  category: 'cycle',
  defaultView: 'series',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['dateRange'],
    properties: {
      dateRange: DATE_RANGE_FRAGMENT,
      granularity: GRANULARITY_FRAGMENT,
      scope: SCOPE_FRAGMENT,
    },
  },
  defaultParams: {
    dateRange: { from: defaultFromDate(), to: defaultToDate() },
    granularity: 'day',
    scope: { spaceUuids: [], projectUuids: [] },
  },

  async run(params, ctx): Promise<ReportResult> {
    const granularity = params.granularity ?? 'day';
    const trunc = truncFor(granularity);
    const from = params.dateRange.from;
    const to = params.dateRange.to;
    const spaceUuids = params.scope?.spaceUuids ?? [];
    const projectUuids = params.scope?.projectUuids ?? [];

    const buildBase = () => {
      const qb = ctx.dataSource
        .createQueryBuilder()
        .from('task', 't')
        .innerJoin('project', 'p', 'p.id = t.project_id')
        .leftJoin('space', 's', 's.id = p.space_id')
        .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
        .andWhere('t.deleted_at IS NULL');
      if (spaceUuids.length > 0) qb.andWhere('s.uuid IN (:...spaceUuids)', { spaceUuids });
      if (projectUuids.length > 0) qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });
      return qb;
    };

    const createdRows = await buildBase()
      .select(`date_trunc('${trunc}', t.created_at)::date`, 'bucket')
      .addSelect('COUNT(*)::int', 'count')
      .andWhere('t.created_at >= :from::date', { from })
      .andWhere(`t.created_at < (:to::date + INTERVAL '1 day')`, { to })
      .groupBy('bucket')
      .orderBy('bucket', 'ASC')
      .getRawMany<{ bucket: Date; count: number }>();

    const completedRows = await buildBase()
      .select(`date_trunc('${trunc}', COALESCE(t.deployed_at, t.updated_at))::date`, 'bucket')
      .addSelect('COUNT(*)::int', 'count')
      .andWhere('t.overall_status = :done', { done: TaskOverallStatus.Done })
      .andWhere(`COALESCE(t.deployed_at, t.updated_at) >= :from::date`, { from })
      .andWhere(`COALESCE(t.deployed_at, t.updated_at) < (:to::date + INTERVAL '1 day')`, { to })
      .groupBy('bucket')
      .orderBy('bucket', 'ASC')
      .getRawMany<{ bucket: Date; count: number }>();

    const scope = cumulative(createdRows);
    const completed = cumulative(completedRows);

    const lastScope = scope.length > 0 ? scope[scope.length - 1].y : 0;
    const lastCompleted = completed.length > 0 ? completed[completed.length - 1].y : 0;

    return {
      key: 'burnup',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'series',
      series: [
        { name: 'Scope', points: scope },
        { name: 'Completed', points: completed },
      ],
      summary: {
        finalScope: lastScope,
        finalCompleted: lastCompleted,
        remaining: Math.max(0, lastScope - lastCompleted),
        completionPct:
          lastScope === 0 ? '—' : `${Math.round((lastCompleted / lastScope) * 100)}%`,
      },
      meta: {
        totalCount: scope.length + completed.length,
        durationMs: 0,
      },
    };
  },
};

function cumulative(rows: Array<{ bucket: Date; count: number }>): ReportSeriesPoint[] {
  let running = 0;
  return rows.map((r) => {
    running += Number(r.count);
    return { x: toIsoDate(r.bucket), y: running };
  });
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
  d.setDate(d.getDate() - 30);
  return d.toISOString().slice(0, 10);
}

function defaultToDate(): string {
  return new Date().toISOString().slice(0, 10);
}

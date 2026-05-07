import {
  DATE_RANGE_FRAGMENT,
  DateRangeParams,
  GRANULARITY_FRAGMENT,
  GranularityParams,
} from './shared/param-fragments';
import type { ReportDefinition, ReportResult, ReportSeriesPoint } from './types';

export interface PrThroughputParams extends Record<string, unknown> {
  dateRange: DateRangeParams;
  granularity?: GranularityParams;
  repos?: string[];
  authors?: string[];
}

export const prThroughputDefinition: ReportDefinition<PrThroughputParams> = {
  key: 'pr-throughput',
  name: 'PR Throughput',
  description:
    'Pull requests opened, merged, and closed per period. Pairs with PR Review Time to show the full delivery picture.',
  category: 'flow',
  defaultView: 'series',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['dateRange'],
    properties: {
      dateRange: DATE_RANGE_FRAGMENT,
      granularity: GRANULARITY_FRAGMENT,
      repos: { type: 'array', items: { type: 'string' }, default: [] },
      authors: { type: 'array', items: { type: 'string' }, default: [] },
    },
  },
  defaultParams: {
    dateRange: { from: defaultFromDate(), to: defaultToDate() },
    granularity: 'week',
    repos: [],
    authors: [],
  },

  async run(params, ctx): Promise<ReportResult> {
    const granularity = params.granularity ?? 'week';
    const trunc = truncFor(granularity);
    const from = params.dateRange.from;
    const to = params.dateRange.to;
    const repos = params.repos ?? [];
    const authors = params.authors ?? [];

    const baseFilters = (qb: ReturnType<typeof ctx.dataSource.createQueryBuilder>) => {
      qb.from('task_pull_request', 'pr')
        .innerJoin('task', 't', 't.id = pr.task_id')
        .innerJoin('project', 'p', 'p.id = t.project_id')
        .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
        .andWhere('t.deleted_at IS NULL');
      if (repos.length > 0) qb.andWhere('pr.repo IN (:...repos)', { repos });
      if (authors.length > 0) qb.andWhere('pr.author IN (:...authors)', { authors });
      return qb;
    };

    const openedRows = await baseFilters(ctx.dataSource.createQueryBuilder())
      .select(`date_trunc('${trunc}', pr.created_at)::date`, 'bucket')
      .addSelect('COUNT(*)::int', 'count')
      .andWhere('pr.created_at >= :from::date', { from })
      .andWhere(`pr.created_at < (:to::date + INTERVAL '1 day')`, { to })
      .groupBy('bucket')
      .orderBy('bucket', 'ASC')
      .getRawMany<{ bucket: Date; count: number }>();

    const mergedRows = await baseFilters(ctx.dataSource.createQueryBuilder())
      .select(`date_trunc('${trunc}', pr.merged_at)::date`, 'bucket')
      .addSelect('COUNT(*)::int', 'count')
      .andWhere(`pr.status = 'MERGED'`)
      .andWhere('pr.merged_at IS NOT NULL')
      .andWhere('pr.merged_at >= :from::date', { from })
      .andWhere(`pr.merged_at < (:to::date + INTERVAL '1 day')`, { to })
      .groupBy('bucket')
      .orderBy('bucket', 'ASC')
      .getRawMany<{ bucket: Date; count: number }>();

    const closedRows = await baseFilters(ctx.dataSource.createQueryBuilder())
      .select(`date_trunc('${trunc}', pr.updated_at)::date`, 'bucket')
      .addSelect('COUNT(*)::int', 'count')
      .andWhere(`pr.status = 'CLOSED'`)
      .andWhere('pr.updated_at >= :from::date', { from })
      .andWhere(`pr.updated_at < (:to::date + INTERVAL '1 day')`, { to })
      .groupBy('bucket')
      .orderBy('bucket', 'ASC')
      .getRawMany<{ bucket: Date; count: number }>();

    const opened: ReportSeriesPoint[] = openedRows.map((r) => ({
      x: toIsoDate(r.bucket),
      y: Number(r.count),
    }));
    const merged: ReportSeriesPoint[] = mergedRows.map((r) => ({
      x: toIsoDate(r.bucket),
      y: Number(r.count),
    }));
    const closed: ReportSeriesPoint[] = closedRows.map((r) => ({
      x: toIsoDate(r.bucket),
      y: Number(r.count),
    }));

    const totalOpened = sum(opened);
    const totalMerged = sum(merged);
    const totalClosed = sum(closed);

    return {
      key: 'pr-throughput',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'series',
      series: [
        { name: 'Opened', points: opened },
        { name: 'Merged', points: merged },
        { name: 'Closed', points: closed },
      ],
      summary: {
        opened: totalOpened,
        merged: totalMerged,
        closed: totalClosed,
        mergeRate:
          totalOpened === 0 ? '—' : `${Math.round((totalMerged / totalOpened) * 100)}%`,
      },
      meta: {
        totalCount: opened.length + merged.length + closed.length,
        durationMs: 0,
      },
    };
  },
};

function sum(points: ReportSeriesPoint[]): number {
  return points.reduce((s, p) => s + p.y, 0);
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

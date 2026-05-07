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

export interface CumulativeFlowParams extends Record<string, unknown> {
  dateRange: DateRangeParams;
  granularity?: GranularityParams;
  scope?: ScopeParams;
}

interface BucketCounts {
  bucket: string;
  todo: number;
  active: number;
  done: number;
}

export const cumulativeFlowDefinition: ReportDefinition<CumulativeFlowParams> = {
  key: 'cumulative-flow',
  name: 'Cumulative Flow',
  description:
    'Status counts stacked over time. Plateaus mean throughput is healthy; widening colored bands indicate work piling up in a stage.',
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

    // Generate the bucket axis on the DB side then left-join task counts. For
    // each bucket b, we count tasks where created_at <= b (existed by then),
    // and split them into Todo / Active / Done based on whether they were
    // completed by b.
    const series = `series_buckets`;
    const seriesExpr = `SELECT generate_series(date_trunc('${trunc}', :from::date), date_trunc('${trunc}', :to::date), '1 ${trunc}'::interval)::date AS bucket`;

    const qb = ctx.dataSource
      .createQueryBuilder()
      .from(`(${seriesExpr})`, series)
      .leftJoin(
        `(SELECT t.id, t.created_at, COALESCE(t.deployed_at, t.updated_at) AS done_at, t.overall_status, t.deleted_at, p.workspace_id, p.uuid AS p_uuid, s.uuid AS s_uuid FROM task t INNER JOIN project p ON p.id = t.project_id LEFT JOIN space s ON s.id = p.space_id)`,
        't',
        't.created_at <= series_buckets.bucket + INTERVAL \'1 day\'',
      )
      .where('t.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .setParameter('from', from)
      .setParameter('to', to);

    if (spaceUuids.length > 0) qb.andWhere('t.s_uuid IN (:...spaceUuids)', { spaceUuids });
    if (projectUuids.length > 0) qb.andWhere('t.p_uuid IN (:...projectUuids)', { projectUuids });

    qb.select('series_buckets.bucket', 'bucket')
      .addSelect(
        `SUM(CASE WHEN t.overall_status = '${TaskOverallStatus.Done}' AND t.done_at <= series_buckets.bucket + INTERVAL '1 day' THEN 1 ELSE 0 END)::int`,
        'done',
      )
      .addSelect(
        `SUM(CASE WHEN t.overall_status NOT IN ('${TaskOverallStatus.Done}', '${TaskOverallStatus.Cancelled}') AND t.id IS NOT NULL THEN 1 ELSE 0 END)::int`,
        'open',
      )
      .addSelect('COUNT(DISTINCT t.id)::int', 'total')
      .groupBy('series_buckets.bucket')
      .orderBy('series_buckets.bucket', 'ASC');

    const rawRows = await qb.getRawMany<{
      bucket: Date | string;
      done: number;
      open: number;
      total: number;
    }>();

    // Use the second-pass approach: directly compute Todo (= total - open - done is wrong because
    // total includes done; better: total - done = currently open; we then split open into Todo/Active.
    // For the snapshot CFD we keep the simpler 2-band split (Open vs Done) which is the most
    // useful in practice without per-day status snapshots.

    const bucketsCounts: BucketCounts[] = rawRows.map((r) => {
      const bucket = toIsoDate(r.bucket);
      const total = Number(r.total);
      const done = Number(r.done);
      const open = Math.max(0, total - done);
      return {
        bucket,
        todo: 0, // Todo/Active split is unreliable historically without snapshots
        active: open,
        done,
      };
    });

    const openSeries: ReportSeriesPoint[] = bucketsCounts.map((b) => ({
      x: b.bucket,
      y: b.active,
    }));
    const doneSeries: ReportSeriesPoint[] = bucketsCounts.map((b) => ({
      x: b.bucket,
      y: b.done,
    }));

    const peakOpen = bucketsCounts.reduce((m, b) => Math.max(m, b.active), 0);
    const finalOpen = bucketsCounts.length > 0 ? bucketsCounts[bucketsCounts.length - 1].active : 0;
    const finalDone = bucketsCounts.length > 0 ? bucketsCounts[bucketsCounts.length - 1].done : 0;

    return {
      key: 'cumulative-flow',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'series',
      series: [
        { name: 'Open', points: openSeries },
        { name: 'Done', points: doneSeries },
      ],
      summary: {
        buckets: bucketsCounts.length,
        peakOpen,
        endingOpen: finalOpen,
        endingDone: finalDone,
      },
      meta: {
        totalCount: bucketsCounts.length,
        durationMs: 0,
      },
    };
  },
};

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

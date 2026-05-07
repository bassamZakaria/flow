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

export interface LeadTimeParams extends Record<string, unknown> {
  dateRange: DateRangeParams;
  granularity?: GranularityParams;
  scope?: ScopeParams;
  taskTypes?: Array<'EPIC' | 'TASK' | 'BUG'>;
}

export const leadTimeDefinition: ReportDefinition<LeadTimeParams> = {
  key: 'lead-time',
  name: 'Lead Time',
  description:
    'Time from task creation to completion, bucketed by completion date. Reflects total time work spent in the system, including TODO time.',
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
      taskTypes: {
        type: 'array',
        items: { enum: ['EPIC', 'TASK', 'BUG'] },
        default: [],
      },
    },
  },
  defaultParams: {
    dateRange: { from: defaultFromDate(), to: defaultToDate() },
    granularity: 'week',
    scope: { spaceUuids: [], projectUuids: [] },
    taskTypes: [],
  },

  async run(params, ctx): Promise<ReportResult> {
    const granularity = params.granularity ?? 'week';
    const trunc = truncFor(granularity);
    const from = params.dateRange.from;
    const to = params.dateRange.to;
    const spaceUuids = params.scope?.spaceUuids ?? [];
    const projectUuids = params.scope?.projectUuids ?? [];
    const taskTypes = params.taskTypes ?? [];

    const qb = ctx.dataSource
      .createQueryBuilder()
      .from('task', 't')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .leftJoin('space', 's', 's.id = p.space_id')
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('t.overall_status = :done', { done: TaskOverallStatus.Done })
      .andWhere(`COALESCE(t.deployed_at, t.updated_at) >= :from::date`, { from })
      .andWhere(`COALESCE(t.deployed_at, t.updated_at) < (:to::date + INTERVAL '1 day')`, { to });

    if (taskTypes.length > 0) qb.andWhere('t.type IN (:...taskTypes)', { taskTypes });
    if (spaceUuids.length > 0) qb.andWhere('s.uuid IN (:...spaceUuids)', { spaceUuids });
    if (projectUuids.length > 0) qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });

    qb.select(
      `date_trunc('${trunc}', COALESCE(t.deployed_at, t.updated_at))::date`,
      'bucket',
    )
      .addSelect(
        `AVG(EXTRACT(EPOCH FROM (COALESCE(t.deployed_at, t.updated_at) - t.created_at)) / 3600)`,
        'avgHours',
      )
      .addSelect('COUNT(*)::int', 'count')
      .groupBy('bucket')
      .orderBy('bucket', 'ASC');

    const rows = await qb.getRawMany<{
      bucket: Date;
      avgHours: string | number;
      count: number;
    }>();

    const avgPoints: ReportSeriesPoint[] = rows.map((r) => ({
      x: toIsoDate(r.bucket),
      y: round1(Number(r.avgHours)),
    }));
    const countPoints: ReportSeriesPoint[] = rows.map((r) => ({
      x: toIsoDate(r.bucket),
      y: Number(r.count),
    }));

    const totalCompleted = countPoints.reduce((s, p) => s + p.y, 0);
    const overallAvg =
      totalCompleted === 0
        ? 0
        : rows.reduce((s, r) => s + Number(r.avgHours) * Number(r.count), 0) / totalCompleted;

    return {
      key: 'lead-time',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'series',
      series: [
        { name: 'Avg lead time (h)', points: avgPoints },
        { name: 'Completed', points: countPoints },
      ],
      summary: {
        completed: totalCompleted,
        avgHours: round1(overallAvg),
      },
      meta: {
        totalCount: rows.length,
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

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function defaultFromDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 90);
  return d.toISOString().slice(0, 10);
}

function defaultToDate(): string {
  return new Date().toISOString().slice(0, 10);
}

import { TaskOverallStatus, TaskType, TaskPriority } from '@/common/enums/domain.enums';
import {
  DATE_RANGE_FRAGMENT,
  DateRangeParams,
  GRANULARITY_FRAGMENT,
  GranularityParams,
  SCOPE_FRAGMENT,
  ScopeParams,
} from './shared/param-fragments';
import type { ReportDefinition, ReportResult, ReportSeriesPoint } from './types';

export interface BugTrendsParams extends Record<string, unknown> {
  dateRange: DateRangeParams;
  granularity?: GranularityParams;
  scope?: ScopeParams;
  severities?: Array<'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE'>;
}

export const bugTrendsDefinition: ReportDefinition<BugTrendsParams> = {
  key: 'bug-trends',
  name: 'Bug Trends',
  description:
    'Bugs created vs resolved over time, plus the running open bug count. When created consistently outpaces resolved, technical debt is accumulating.',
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
      severities: {
        type: 'array',
        items: { enum: ['URGENT', 'HIGH', 'MEDIUM', 'LOW', 'NONE'] },
        default: [],
      },
    },
  },
  defaultParams: {
    dateRange: { from: defaultFromDate(), to: defaultToDate() },
    granularity: 'week',
    scope: { spaceUuids: [], projectUuids: [] },
    severities: [],
  },

  async run(params, ctx): Promise<ReportResult> {
    const granularity = params.granularity ?? 'week';
    const trunc = truncFor(granularity);
    const from = params.dateRange.from;
    const to = params.dateRange.to;
    const spaceUuids = params.scope?.spaceUuids ?? [];
    const projectUuids = params.scope?.projectUuids ?? [];
    const severities = (params.severities ?? []) as TaskPriority[];

    const buildBase = () => {
      const qb = ctx.dataSource
        .createQueryBuilder()
        .from('task', 't')
        .innerJoin('project', 'p', 'p.id = t.project_id')
        .leftJoin('space', 's', 's.id = p.space_id')
        .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
        .andWhere('t.deleted_at IS NULL')
        .andWhere('t.type = :bug', { bug: TaskType.Bug });
      if (severities.length > 0) qb.andWhere('t.priority IN (:...severities)', { severities });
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

    const resolvedRows = await buildBase()
      .select(`date_trunc('${trunc}', COALESCE(t.deployed_at, t.updated_at))::date`, 'bucket')
      .addSelect('COUNT(*)::int', 'count')
      .andWhere('t.overall_status = :done', { done: TaskOverallStatus.Done })
      .andWhere(`COALESCE(t.deployed_at, t.updated_at) >= :from::date`, { from })
      .andWhere(`COALESCE(t.deployed_at, t.updated_at) < (:to::date + INTERVAL '1 day')`, { to })
      .groupBy('bucket')
      .orderBy('bucket', 'ASC')
      .getRawMany<{ bucket: Date; count: number }>();

    const openCountRow = await buildBase()
      .select('COUNT(*)::int', 'count')
      .andWhere('t.overall_status NOT IN (:...done)', {
        done: [TaskOverallStatus.Done, TaskOverallStatus.Cancelled],
      })
      .getRawOne<{ count: number }>();

    const createdPoints: ReportSeriesPoint[] = createdRows.map((r) => ({
      x: toIsoDate(r.bucket),
      y: Number(r.count),
    }));
    const resolvedPoints: ReportSeriesPoint[] = resolvedRows.map((r) => ({
      x: toIsoDate(r.bucket),
      y: Number(r.count),
    }));

    const totalCreated = createdPoints.reduce((s, p) => s + p.y, 0);
    const totalResolved = resolvedPoints.reduce((s, p) => s + p.y, 0);

    return {
      key: 'bug-trends',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'series',
      series: [
        { name: 'Bugs created', points: createdPoints },
        { name: 'Bugs resolved', points: resolvedPoints },
      ],
      summary: {
        created: totalCreated,
        resolved: totalResolved,
        net: totalCreated - totalResolved,
        currentlyOpen: Number(openCountRow?.count ?? 0),
      },
      meta: {
        totalCount: createdPoints.length + resolvedPoints.length,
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
  d.setDate(d.getDate() - 90);
  return d.toISOString().slice(0, 10);
}

function defaultToDate(): string {
  return new Date().toISOString().slice(0, 10);
}

import { TaskOverallStatus } from '@/common/enums/domain.enums';
import { SCOPE_FRAGMENT, ScopeParams } from './shared/param-fragments';
import type { ReportColumn, ReportDefinition, ReportResult } from './types';

export interface StatusDistributionParams extends Record<string, unknown> {
  scope?: ScopeParams;
  asOfDate?: string;
}

const COLUMNS: ReportColumn[] = [
  { key: 'status', label: 'Status', type: 'badge' },
  { key: 'count', label: 'Count', type: 'number' },
  { key: 'percent', label: '% of total', type: 'string' },
];

interface Row {
  status: TaskOverallStatus;
  count: number;
  percent: string;
}

const STATUS_ORDER: TaskOverallStatus[] = [
  TaskOverallStatus.Todo,
  TaskOverallStatus.Active,
  TaskOverallStatus.Done,
  TaskOverallStatus.Cancelled,
];

export const statusDistributionDefinition: ReportDefinition<StatusDistributionParams> = {
  key: 'status-distribution',
  name: 'Status Distribution',
  description:
    'Snapshot count of tasks by overall status. Useful for sanity-checking workflow health at a single point in time.',
  category: 'flow',
  defaultView: 'summary',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      scope: SCOPE_FRAGMENT,
      asOfDate: { type: 'string', format: 'date' },
    },
  },
  defaultParams: {
    scope: { spaceUuids: [], projectUuids: [] },
  },

  async run(params, ctx): Promise<ReportResult> {
    const spaceUuids = params.scope?.spaceUuids ?? [];
    const projectUuids = params.scope?.projectUuids ?? [];
    const asOf = params.asOfDate;

    const qb = ctx.dataSource
      .createQueryBuilder()
      .select('t.overall_status', 'status')
      .addSelect('COUNT(*)::int', 'count')
      .from('task', 't')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .leftJoin('space', 's', 's.id = p.space_id')
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL');

    if (asOf) {
      qb.andWhere(`t.created_at <= (:asOf::date + INTERVAL '1 day')`, { asOf });
    }
    if (spaceUuids.length > 0) qb.andWhere('s.uuid IN (:...spaceUuids)', { spaceUuids });
    if (projectUuids.length > 0) qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });

    qb.groupBy('t.overall_status');

    const rawRows = await qb.getRawMany<{ status: TaskOverallStatus; count: number }>();

    const total = rawRows.reduce((s, r) => s + Number(r.count), 0);
    const byStatus = new Map(rawRows.map((r) => [r.status, Number(r.count)]));

    const rows: Row[] = STATUS_ORDER.map((s) => {
      const count = byStatus.get(s) ?? 0;
      const pct = total === 0 ? 0 : (count / total) * 100;
      return {
        status: s,
        count,
        percent: total === 0 ? '—' : `${Math.round(pct)}%`,
      };
    });

    const series = [
      {
        name: 'Tasks',
        points: rows.map((r) => ({ x: r.status, y: r.count })),
      },
    ];

    return {
      key: 'status-distribution',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'summary',
      columns: COLUMNS,
      rows: rows as unknown as Array<Record<string, unknown>>,
      series,
      summary: {
        total,
        todo: byStatus.get(TaskOverallStatus.Todo) ?? 0,
        active: byStatus.get(TaskOverallStatus.Active) ?? 0,
        done: byStatus.get(TaskOverallStatus.Done) ?? 0,
        cancelled: byStatus.get(TaskOverallStatus.Cancelled) ?? 0,
      },
      meta: {
        totalCount: rows.length,
        durationMs: 0,
      },
    };
  },
};

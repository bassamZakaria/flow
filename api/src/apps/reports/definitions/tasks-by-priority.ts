import { TaskPriority } from '@/common/enums/domain.enums';
import { SCOPE_FRAGMENT, ScopeParams } from './shared/param-fragments';
import type { ReportColumn, ReportDefinition, ReportResult } from './types';

export interface TasksByPriorityParams extends Record<string, unknown> {
  scope?: ScopeParams;
  statuses?: Array<'TODO' | 'ACTIVE' | 'DONE' | 'CANCELLED'>;
}

const COLUMNS: ReportColumn[] = [
  { key: 'priority', label: 'Priority', type: 'badge' },
  { key: 'count', label: 'Count', type: 'number' },
  { key: 'percentOfOpen', label: '% of open', type: 'string' },
];

interface Row {
  priority: TaskPriority;
  count: number;
  percentOfOpen: string;
}

const PRIORITY_ORDER: TaskPriority[] = [
  TaskPriority.Urgent,
  TaskPriority.High,
  TaskPriority.Medium,
  TaskPriority.Low,
  TaskPriority.None,
];

export const tasksByPriorityDefinition: ReportDefinition<TasksByPriorityParams> = {
  key: 'tasks-by-priority',
  name: 'Tasks by Priority',
  description:
    'How open work is split across priority bands. Use it to confirm capacity is steered toward the highest bands.',
  category: 'flow',
  defaultView: 'summary',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      scope: SCOPE_FRAGMENT,
      statuses: {
        type: 'array',
        items: { enum: ['TODO', 'ACTIVE', 'DONE', 'CANCELLED'] },
        default: ['TODO', 'ACTIVE'],
      },
    },
  },
  defaultParams: {
    scope: { spaceUuids: [], projectUuids: [] },
    statuses: ['TODO', 'ACTIVE'],
  },

  async run(params, ctx): Promise<ReportResult> {
    const spaceUuids = params.scope?.spaceUuids ?? [];
    const projectUuids = params.scope?.projectUuids ?? [];
    const statuses = (params.statuses ?? ['TODO', 'ACTIVE']) as string[];

    const qb = ctx.dataSource
      .createQueryBuilder()
      .select('t.priority', 'priority')
      .addSelect('COUNT(*)::int', 'count')
      .from('task', 't')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .leftJoin('space', 's', 's.id = p.space_id')
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere('t.overall_status IN (:...statuses)', { statuses });

    if (spaceUuids.length > 0) qb.andWhere('s.uuid IN (:...spaceUuids)', { spaceUuids });
    if (projectUuids.length > 0) qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });

    qb.groupBy('t.priority');

    const rawRows = await qb.getRawMany<{ priority: TaskPriority; count: number }>();

    const total = rawRows.reduce((s, r) => s + Number(r.count), 0);
    const byPriority = new Map(rawRows.map((r) => [r.priority, Number(r.count)]));

    const rows: Row[] = PRIORITY_ORDER.map((p) => {
      const count = byPriority.get(p) ?? 0;
      const pct = total === 0 ? 0 : (count / total) * 100;
      return {
        priority: p,
        count,
        percentOfOpen: total === 0 ? '—' : `${Math.round(pct)}%`,
      };
    }).filter((r) => r.count > 0);

    const series = [
      {
        name: 'Open tasks',
        points: rows.map((r) => ({ x: r.priority, y: r.count })),
      },
    ];

    return {
      key: 'tasks-by-priority',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'summary',
      columns: COLUMNS,
      rows: rows as unknown as Array<Record<string, unknown>>,
      series,
      summary: {
        total,
        urgent: byPriority.get(TaskPriority.Urgent) ?? 0,
        high: byPriority.get(TaskPriority.High) ?? 0,
        medium: byPriority.get(TaskPriority.Medium) ?? 0,
        low: byPriority.get(TaskPriority.Low) ?? 0,
        none: byPriority.get(TaskPriority.None) ?? 0,
      },
      meta: {
        totalCount: rows.length,
        durationMs: 0,
      },
    };
  },
};


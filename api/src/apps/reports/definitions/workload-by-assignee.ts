import { TaskOverallStatus } from '@/common/enums/domain.enums';
import { SCOPE_FRAGMENT, ScopeParams } from './shared/param-fragments';
import type { ReportColumn, ReportDefinition, ReportResult } from './types';

export interface WorkloadByAssigneeParams extends Record<string, unknown> {
  scope?: ScopeParams;
  statuses?: Array<'TODO' | 'ACTIVE' | 'DONE' | 'CANCELLED'>;
}

const COLUMNS: ReportColumn[] = [
  { key: 'assignee', label: 'Assignee', type: 'user' },
  { key: 'todoCount', label: 'Todo', type: 'number' },
  { key: 'activeCount', label: 'Active', type: 'number' },
  { key: 'overdueCount', label: 'Overdue', type: 'number' },
  { key: 'totalOpen', label: 'Total open', type: 'number' },
];

interface Row {
  assignee: string;
  assigneeUuid: string | null;
  todoCount: number;
  activeCount: number;
  overdueCount: number;
  totalOpen: number;
}

export const workloadByAssigneeDefinition: ReportDefinition<WorkloadByAssigneeParams> = {
  key: 'workload-by-assignee',
  name: 'Workload by Assignee',
  description:
    'Open work per person, split by status with overdue count. Helps PMs/squad leaders/mentors balance load.',
  category: 'people',
  defaultView: 'table',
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
      .from('task', 't')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .leftJoin('space', 's', 's.id = p.space_id')
      .leftJoin('user', 'u', 'u.id = t.assignee_id')
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere('t.overall_status IN (:...statuses)', { statuses });

    if (spaceUuids.length > 0) qb.andWhere('s.uuid IN (:...spaceUuids)', { spaceUuids });
    if (projectUuids.length > 0) qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });

    qb.select(
      `COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), '— Unassigned —')`,
      'assignee',
    )
      .addSelect('u.uuid', 'assigneeUuid')
      .addSelect(
        `SUM(CASE WHEN t.overall_status = '${TaskOverallStatus.Todo}' THEN 1 ELSE 0 END)::int`,
        'todoCount',
      )
      .addSelect(
        `SUM(CASE WHEN t.overall_status = '${TaskOverallStatus.Active}' THEN 1 ELSE 0 END)::int`,
        'activeCount',
      )
      .addSelect(
        `SUM(CASE WHEN t.due_date IS NOT NULL AND t.due_date < now() AND t.overall_status NOT IN ('${TaskOverallStatus.Done}', '${TaskOverallStatus.Cancelled}') THEN 1 ELSE 0 END)::int`,
        'overdueCount',
      )
      .addSelect('COUNT(*)::int', 'totalOpen');

    qb.groupBy('assignee').addGroupBy('u.uuid').orderBy('"totalOpen"', 'DESC').limit(500);

    const rawRows = await qb.getRawMany<{
      assignee: string;
      assigneeUuid: string | null;
      todoCount: number;
      activeCount: number;
      overdueCount: number;
      totalOpen: number;
    }>();

    const rows: Row[] = rawRows.map((r) => ({
      assignee: r.assignee,
      assigneeUuid: r.assigneeUuid,
      todoCount: Number(r.todoCount),
      activeCount: Number(r.activeCount),
      overdueCount: Number(r.overdueCount),
      totalOpen: Number(r.totalOpen),
    }));

    const totalOpen = rows.reduce((s, r) => s + r.totalOpen, 0);
    const totalOverdue = rows.reduce((s, r) => s + r.overdueCount, 0);

    return {
      key: 'workload-by-assignee',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'table',
      columns: COLUMNS,
      rows: rows as unknown as Array<Record<string, unknown>>,
      summary: {
        people: rows.length,
        totalOpen,
        totalOverdue,
      },
      meta: {
        totalCount: rows.length,
        durationMs: 0,
      },
    };
  },
};

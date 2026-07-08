import { TaskOverallStatus, TaskPriority } from '@/common/enums/domain.enums';
import {
  ASSIGNEE_FILTER_FRAGMENT,
  AssigneeFilterParams,
  PRIORITY_FRAGMENT,
  PriorityFilterParams,
  SCOPE_FRAGMENT,
  ScopeParams,
} from './shared/param-fragments';
import type { ReportColumn, ReportDefinition, ReportResult } from './types';

export interface OverdueTasksParams extends Record<string, unknown> {
  scope?: ScopeParams;
  priorities?: PriorityFilterParams;
  assignees?: AssigneeFilterParams;
  groupBy?: 'none' | 'space' | 'project' | 'priority' | 'assignee';
}

const COLUMNS: ReportColumn[] = [
  { key: 'taskKey', label: 'Task', type: 'string' },
  { key: 'title', label: 'Title', type: 'string' },
  { key: 'project', label: 'Project', type: 'string' },
  { key: 'priority', label: 'Priority', type: 'badge' },
  { key: 'assignee', label: 'Assignee', type: 'user' },
  { key: 'dueDate', label: 'Due', type: 'date' },
  { key: 'overdueHours', label: 'Overdue', type: 'duration' },
];

interface Row {
  uuid: string;
  taskKey: string;
  title: string;
  project: string;
  space: string | null;
  priority: TaskPriority;
  assignee: string | null;
  assigneeId: number | null;
  dueDate: Date;
  overdueHours: number;
  _group?: string;
}

export const overdueTasksDefinition: ReportDefinition<OverdueTasksParams> = {
  key: 'overdue-tasks',
  name: 'Overdue Tasks',
  description:
    'Tasks past their due date and not yet done. Surfaces what is slipping for project managers, tech leads, and squad leaders.',
  category: 'flow',
  defaultView: 'table',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      scope: SCOPE_FRAGMENT,
      priorities: PRIORITY_FRAGMENT,
      assignees: ASSIGNEE_FILTER_FRAGMENT,
      groupBy: {
        enum: ['none', 'space', 'project', 'priority', 'assignee'],
        default: 'project',
      },
    },
  },
  defaultParams: {
    scope: { spaceUuids: [], projectUuids: [] },
    priorities: [],
    assignees: { assigneeUuids: [], includeUnassigned: true },
    groupBy: 'project',
  },

  async run(params, ctx): Promise<ReportResult> {
    const priorities = (params.priorities ?? []).map((p) => p.toUpperCase());
    const spaceUuids = params.scope?.spaceUuids ?? [];
    const projectUuids = params.scope?.projectUuids ?? [];
    const assigneeUuids = params.assignees?.assigneeUuids ?? [];
    const includeUnassigned = params.assignees?.includeUnassigned ?? true;
    const groupBy = params.groupBy ?? 'project';

    const qb = ctx.dataSource
      .createQueryBuilder()
      .select([
        't.uuid AS uuid',
        `'TASK-' || t.task_number AS taskKey`,
        't.title AS title',
        't.priority AS priority',
        't.due_date AS "dueDate"',
        'p.name AS project',
        's.name AS space',
        `TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS assignee`,
        'u.id AS assignee_id',
        'u.uuid AS assignee_uuid',
        `EXTRACT(EPOCH FROM (now() - t.due_date)) / 3600 AS "overdueHours"`,
      ])
      .from('task', 't')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .leftJoin('space', 's', 's.id = p.space_id')
      .leftJoin('user', 'u', 'u.id = t.assignee_id')
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere('t.due_date IS NOT NULL')
      .andWhere('t.due_date < now()')
      .andWhere('t.overall_status NOT IN (:...done)', {
        done: [TaskOverallStatus.Done, TaskOverallStatus.Cancelled],
      });

    if (priorities.length > 0) {
      qb.andWhere('t.priority IN (:...priorities)', { priorities });
    }
    if (spaceUuids.length > 0) {
      qb.andWhere('s.uuid IN (:...spaceUuids)', { spaceUuids });
    }
    if (projectUuids.length > 0) {
      qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });
    }
    if (assigneeUuids.length > 0 && includeUnassigned) {
      qb.andWhere('(u.uuid IN (:...assigneeUuids) OR t.assignee_id IS NULL)', { assigneeUuids });
    } else if (assigneeUuids.length > 0) {
      qb.andWhere('u.uuid IN (:...assigneeUuids)', { assigneeUuids });
    } else if (!includeUnassigned) {
      qb.andWhere('t.assignee_id IS NOT NULL');
    }

    qb.orderBy('"overdueHours"', 'DESC').limit(500);

    const rawRows = await qb.getRawMany<{
      uuid: string;
      taskkey: string;
      title: string;
      priority: TaskPriority;
      dueDate: Date;
      project: string;
      space: string | null;
      assignee: string | null;
      assignee_id: number | null;
      overdueHours: string | number;
    }>();

    const rows: Row[] = rawRows.map((r) => ({
      uuid: r.uuid,
      taskKey: r.taskkey,
      title: r.title,
      project: r.project,
      space: r.space,
      priority: r.priority,
      assignee: r.assignee && r.assignee.length > 0 ? r.assignee : null,
      assigneeId: r.assignee_id,
      dueDate: r.dueDate,
      overdueHours: Number(r.overdueHours),
      _group: groupKey(groupBy, r),
    }));

    const overdueHours = rows.map((r) => r.overdueHours);
    const oldestHours = overdueHours.length ? Math.max(...overdueHours) : 0;
    const breachedWeek = overdueHours.filter((h) => h >= 24 * 7).length;

    return {
      key: 'overdue-tasks',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'table',
      columns: COLUMNS,
      rows: rows as unknown as Array<Record<string, unknown>>,
      summary: {
        total: rows.length,
        oldestHours: Math.round(oldestHours * 10) / 10,
        breachedWeek,
      },
      meta: {
        totalCount: rows.length,
        durationMs: 0,
        truncated: rows.length === 500,
      },
    };
  },
};

function groupKey(
  groupBy: OverdueTasksParams['groupBy'],
  row: { project: string; space: string | null; priority: string; assignee: string | null },
): string | undefined {
  switch (groupBy) {
    case 'space':
      return row.space ?? '— No space —';
    case 'project':
      return row.project;
    case 'priority':
      return row.priority;
    case 'assignee':
      return row.assignee && row.assignee.length > 0 ? row.assignee : '— Unassigned —';
    default:
      return undefined;
  }
}

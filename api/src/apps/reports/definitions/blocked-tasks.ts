import { TaskOverallStatus, TaskPriority } from '@/common/enums/domain.enums';
import {
  PRIORITY_FRAGMENT,
  PriorityFilterParams,
  SCOPE_FRAGMENT,
  ScopeParams,
} from './shared/param-fragments';
import type { ReportColumn, ReportDefinition, ReportResult } from './types';

export interface BlockedTasksParams extends Record<string, unknown> {
  scope?: ScopeParams;
  priorities?: PriorityFilterParams;
  groupBy?: 'none' | 'space' | 'project' | 'priority' | 'assignee';
}

const COLUMNS: ReportColumn[] = [
  { key: 'taskKey', label: 'Task', type: 'string' },
  { key: 'title', label: 'Title', type: 'string' },
  { key: 'project', label: 'Project', type: 'string' },
  { key: 'priority', label: 'Priority', type: 'badge' },
  { key: 'assignee', label: 'Assignee', type: 'user' },
  { key: 'blockerCount', label: 'Blockers', type: 'number' },
  { key: 'blockedSince', label: 'Blocked since', type: 'date' },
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
  blockerCount: number;
  blockedSince: Date | null;
  _group?: string;
}

export const blockedTasksDefinition: ReportDefinition<BlockedTasksParams> = {
  key: 'blocked-tasks',
  name: 'Blocked Tasks',
  description:
    'Open tasks with at least one unresolved upstream dependency. Surfaces who is stuck and on what.',
  category: 'flow',
  defaultView: 'table',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      scope: SCOPE_FRAGMENT,
      priorities: PRIORITY_FRAGMENT,
      groupBy: {
        enum: ['none', 'space', 'project', 'priority', 'assignee'],
        default: 'project',
      },
    },
  },
  defaultParams: {
    scope: { spaceUuids: [], projectUuids: [] },
    priorities: [],
    groupBy: 'project',
  },

  async run(params, ctx): Promise<ReportResult> {
    const priorities = (params.priorities ?? []).map((p) => p.toUpperCase());
    const spaceUuids = params.scope?.spaceUuids ?? [];
    const projectUuids = params.scope?.projectUuids ?? [];
    const groupBy = params.groupBy ?? 'project';

    const qb = ctx.dataSource
      .createQueryBuilder()
      .select([
        't.uuid AS uuid',
        `'TASK-' || t.task_number AS taskKey`,
        't.title AS title',
        't.priority AS priority',
        'p.name AS project',
        's.name AS space',
        `TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS assignee`,
        'u.id AS assignee_id',
        `(SELECT COUNT(*) FROM task_dependency td INNER JOIN task pred ON pred.id = td.predecessor_task_id WHERE td.successor_task_id = t.id AND pred.deleted_at IS NULL AND pred.overall_status NOT IN ('DONE', 'CANCELLED'))::int AS "blockerCount"`,
        `(SELECT MIN(td.created_at) FROM task_dependency td INNER JOIN task pred ON pred.id = td.predecessor_task_id WHERE td.successor_task_id = t.id AND pred.deleted_at IS NULL AND pred.overall_status NOT IN ('DONE', 'CANCELLED')) AS "blockedSince"`,
      ])
      .from('task', 't')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .leftJoin('space', 's', 's.id = p.space_id')
      .leftJoin('user', 'u', 'u.id = t.assignee_id')
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere('t.overall_status NOT IN (:...done)', {
        done: [TaskOverallStatus.Done, TaskOverallStatus.Cancelled],
      })
      .andWhere(
        `EXISTS (
          SELECT 1 FROM task_dependency td
          INNER JOIN task pred ON pred.id = td.predecessor_task_id
          WHERE td.successor_task_id = t.id
            AND pred.deleted_at IS NULL
            AND pred.overall_status NOT IN ('DONE', 'CANCELLED')
        )`,
      );

    if (priorities.length > 0) {
      qb.andWhere('t.priority IN (:...priorities)', { priorities });
    }
    if (spaceUuids.length > 0) {
      qb.andWhere('s.uuid IN (:...spaceUuids)', { spaceUuids });
    }
    if (projectUuids.length > 0) {
      qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });
    }

    qb.orderBy('"blockerCount"', 'DESC').addOrderBy('"blockedSince"', 'ASC').limit(500);

    const rawRows = await qb.getRawMany<{
      uuid: string;
      taskkey: string;
      title: string;
      priority: TaskPriority;
      project: string;
      space: string | null;
      assignee: string | null;
      assignee_id: number | null;
      blockerCount: string | number;
      blockedSince: Date | null;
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
      blockerCount: Number(r.blockerCount),
      blockedSince: r.blockedSince,
      _group: groupKey(groupBy, r),
    }));

    const totalBlockers = rows.reduce((sum, r) => sum + r.blockerCount, 0);

    return {
      key: 'blocked-tasks',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'table',
      columns: COLUMNS,
      rows: rows as unknown as Array<Record<string, unknown>>,
      summary: {
        total: rows.length,
        totalBlockers,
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
  groupBy: BlockedTasksParams['groupBy'],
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

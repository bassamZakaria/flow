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

export interface AgingWipParams extends Record<string, unknown> {
  thresholdHours: number;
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
  { key: 'ageHours', label: 'In progress', type: 'duration' },
  { key: 'updatedAt', label: 'Last update', type: 'date' },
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
  ageHours: number;
  updatedAt: Date;
  _group?: string;
}

export const agingWipDefinition: ReportDefinition<AgingWipParams> = {
  key: 'aging-wip',
  name: 'Aging WIP',
  description:
    'Active (in-progress) tasks that have not changed in longer than the threshold. Helps tech leads spot stalled work in flight. Tier chips: amber after 1× threshold, red after 2×.',
  category: 'flow',
  defaultView: 'table',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['thresholdHours'],
    properties: {
      thresholdHours: { type: 'number', minimum: 1, default: 48 },
      scope: SCOPE_FRAGMENT,
      priorities: PRIORITY_FRAGMENT,
      assignees: ASSIGNEE_FILTER_FRAGMENT,
      groupBy: {
        enum: ['none', 'space', 'project', 'priority', 'assignee'],
        default: 'assignee',
      },
    },
  },
  defaultParams: {
    thresholdHours: 48,
    scope: { spaceUuids: [], projectUuids: [] },
    priorities: [],
    assignees: { assigneeUuids: [], includeUnassigned: true },
    groupBy: 'assignee',
  },

  async run(params, ctx): Promise<ReportResult> {
    const threshold = Math.max(1, Number(params.thresholdHours ?? 48));
    const priorities = (params.priorities ?? []).map((p) => p.toUpperCase());
    const spaceUuids = params.scope?.spaceUuids ?? [];
    const projectUuids = params.scope?.projectUuids ?? [];
    const assigneeUuids = params.assignees?.assigneeUuids ?? [];
    const includeUnassigned = params.assignees?.includeUnassigned ?? true;
    const groupBy = params.groupBy ?? 'assignee';

    const qb = ctx.dataSource
      .createQueryBuilder()
      .select([
        't.uuid AS uuid',
        `'TASK-' || t.task_number AS taskKey`,
        't.title AS title',
        't.priority AS priority',
        't.updated_at AS "updatedAt"',
        'p.name AS project',
        's.name AS space',
        `TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS assignee`,
        'u.id AS assignee_id',
        'u.uuid AS assignee_uuid',
        `EXTRACT(EPOCH FROM (now() - t.updated_at)) / 3600 AS "ageHours"`,
      ])
      .from('task', 't')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .leftJoin('space', 's', 's.id = p.space_id')
      .leftJoin('user', 'u', 'u.id = t.assignee_id')
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere('t.overall_status = :active', { active: TaskOverallStatus.Active })
      .andWhere(`t.updated_at < (now() - (:hours::text || ' hours')::interval)`, {
        hours: threshold,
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

    qb.orderBy('"ageHours"', 'DESC').limit(500);

    const rawRows = await qb.getRawMany<{
      uuid: string;
      taskkey: string;
      title: string;
      priority: TaskPriority;
      updatedAt: Date;
      project: string;
      space: string | null;
      assignee: string | null;
      assignee_id: number | null;
      ageHours: string | number;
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
      ageHours: Number(r.ageHours),
      updatedAt: r.updatedAt,
      _group: groupKey(groupBy, r),
    }));

    const ages = rows.map((r) => r.ageHours);
    const breached1x = ages.filter((h) => h >= threshold && h < threshold * 2).length;
    const breached2x = ages.filter((h) => h >= threshold * 2).length;
    const oldestHours = ages.length ? Math.max(...ages) : 0;

    return {
      key: 'aging-wip',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'table',
      columns: COLUMNS,
      rows: rows as unknown as Array<Record<string, unknown>>,
      summary: {
        total: rows.length,
        thresholdHours: threshold,
        oldestHours: Math.round(oldestHours * 10) / 10,
        breached1x,
        breached2x,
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
  groupBy: AgingWipParams['groupBy'],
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

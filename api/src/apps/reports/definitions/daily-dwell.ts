import { TaskOverallStatus, TaskPriority } from '@/common/enums/domain.enums';
import {
  PRIORITY_FRAGMENT,
  PriorityFilterParams,
  SCOPE_FRAGMENT,
  ScopeParams,
} from './shared/param-fragments';
import type { ReportColumn, ReportDefinition, ReportResult } from './types';

export interface DailyDwellParams extends Record<string, unknown> {
  thresholdHours: number;
  scope?: ScopeParams;
  priorities?: PriorityFilterParams;
  includeAssigned?: boolean;
  groupBy?: 'none' | 'space' | 'project' | 'priority' | 'assignee';
}

const COLUMNS: ReportColumn[] = [
  { key: 'taskKey', label: 'Task', type: 'string' },
  { key: 'title', label: 'Title', type: 'string' },
  { key: 'project', label: 'Project', type: 'string' },
  { key: 'priority', label: 'Priority', type: 'badge' },
  { key: 'assignee', label: 'Assignee', type: 'user' },
  { key: 'dwellHours', label: 'Dwell', type: 'duration' },
  { key: 'createdAt', label: 'Created', type: 'date' },
];

interface DwellRow {
  uuid: string;
  taskKey: string;
  title: string;
  project: string;
  space: string | null;
  priority: TaskPriority;
  assignee: string | null;
  assigneeId: number | null;
  dwellHours: number;
  createdAt: Date;
  _group?: string;
}

export const dailyDwellDefinition: ReportDefinition<DailyDwellParams> = {
  key: 'daily-dwell',
  name: 'Daily Dwell',
  description:
    'Tasks waiting to be picked up beyond a configurable threshold. Surfaces unassigned (or optionally assigned-but-not-started) work that has been sitting in TODO. Tier chips: amber after 1× threshold, red after 2×.',
  category: 'flow',
  defaultView: 'table',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['thresholdHours'],
    properties: {
      thresholdHours: { type: 'number', minimum: 1, default: 24 },
      scope: SCOPE_FRAGMENT,
      priorities: PRIORITY_FRAGMENT,
      includeAssigned: { type: 'boolean', default: false },
      groupBy: {
        enum: ['none', 'space', 'project', 'priority', 'assignee'],
        default: 'project',
      },
    },
  },
  defaultParams: {
    thresholdHours: 24,
    scope: { spaceUuids: [], projectUuids: [] },
    priorities: [],
    includeAssigned: false,
    groupBy: 'project',
  },

  async run(params, ctx): Promise<ReportResult> {
    const threshold = Math.max(1, Number(params.thresholdHours ?? 24));
    const includeAssigned = Boolean(params.includeAssigned);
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
        't.created_at AS "createdAt"',
        'p.name AS project',
        's.name AS space',
        's.uuid AS space_uuid',
        'p.uuid AS project_uuid',
        `TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS assignee`,
        'u.id AS assignee_id',
        `EXTRACT(EPOCH FROM (now() - t.created_at)) / 3600 AS "dwellHours"`,
      ])
      .from('task', 't')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .leftJoin('space', 's', 's.id = p.space_id')
      .leftJoin('user', 'u', 'u.id = t.assignee_id')
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere('t.overall_status = :todo', { todo: TaskOverallStatus.Todo })
      .andWhere(`t.created_at < (now() - (:hours::text || ' hours')::interval)`, {
        hours: threshold,
      });

    if (!includeAssigned) {
      qb.andWhere('t.assignee_id IS NULL');
    }
    if (priorities.length > 0) {
      qb.andWhere('t.priority IN (:...priorities)', { priorities });
    }
    if (spaceUuids.length > 0) {
      qb.andWhere('s.uuid IN (:...spaceUuids)', { spaceUuids });
    }
    if (projectUuids.length > 0) {
      qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });
    }

    qb.orderBy('"dwellHours"', 'DESC').limit(500);

    const rawRows = await qb.getRawMany<{
      uuid: string;
      taskkey: string;
      title: string;
      priority: TaskPriority;
      createdAt: Date;
      project: string;
      space: string | null;
      space_uuid: string | null;
      project_uuid: string;
      assignee: string | null;
      assignee_id: number | null;
      dwellHours: string | number;
    }>();

    const rows: DwellRow[] = rawRows.map((r) => ({
      uuid: r.uuid,
      taskKey: r.taskkey,
      title: r.title,
      project: r.project,
      space: r.space,
      priority: r.priority,
      assignee: r.assignee,
      assigneeId: r.assignee_id,
      dwellHours: Number(r.dwellHours),
      createdAt: r.createdAt,
      _group: groupKey(groupBy, r),
    }));

    const dwellHours = rows.map((r) => r.dwellHours);
    const breached1x = dwellHours.filter((h) => h >= threshold && h < threshold * 2).length;
    const breached2x = dwellHours.filter((h) => h >= threshold * 2).length;
    const oldestHours = dwellHours.length ? Math.max(...dwellHours) : 0;
    const medianHours = median(dwellHours);

    return {
      key: 'daily-dwell',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'table',
      columns: COLUMNS,
      rows: rows as unknown as Array<Record<string, unknown>>,
      summary: {
        total: rows.length,
        thresholdHours: threshold,
        oldestHours: Math.round(oldestHours * 10) / 10,
        medianHours: Math.round(medianHours * 10) / 10,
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
  groupBy: DailyDwellParams['groupBy'],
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
      return row.assignee ?? '— Unassigned —';
    default:
      return undefined;
  }
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

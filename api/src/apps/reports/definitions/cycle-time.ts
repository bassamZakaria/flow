import { TaskOverallStatus } from '@/common/enums/domain.enums';
import {
  ASSIGNEE_FILTER_FRAGMENT,
  AssigneeFilterParams,
  DATE_RANGE_FRAGMENT,
  DateRangeParams,
  SCOPE_FRAGMENT,
  ScopeParams,
} from './shared/param-fragments';
import type { ReportColumn, ReportDefinition, ReportResult } from './types';

export interface CycleTimeParams extends Record<string, unknown> {
  dateRange: DateRangeParams;
  scope?: ScopeParams;
  assignees?: AssigneeFilterParams;
  taskTypes?: Array<'EPIC' | 'TASK' | 'BUG'>;
}

const COLUMNS: ReportColumn[] = [
  { key: 'taskKey', label: 'Task', type: 'string' },
  { key: 'title', label: 'Title', type: 'string' },
  { key: 'project', label: 'Project', type: 'string' },
  { key: 'assignee', label: 'Assignee', type: 'user' },
  { key: 'startedAt', label: 'Started', type: 'date' },
  { key: 'completedAt', label: 'Completed', type: 'date' },
  { key: 'cycleHours', label: 'Cycle time', type: 'duration' },
];

interface Row {
  uuid: string;
  taskKey: string;
  title: string;
  project: string;
  assignee: string | null;
  startedAt: Date;
  completedAt: Date;
  cycleHours: number;
}

export const cycleTimeDefinition: ReportDefinition<CycleTimeParams> = {
  key: 'cycle-time',
  name: 'Cycle Time',
  description:
    'Time from when a task first entered active work to when it was completed. p50 / p75 / p95 percentiles surface the long tail.',
  category: 'cycle',
  defaultView: 'table',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['dateRange'],
    properties: {
      dateRange: DATE_RANGE_FRAGMENT,
      scope: SCOPE_FRAGMENT,
      assignees: ASSIGNEE_FILTER_FRAGMENT,
      taskTypes: {
        type: 'array',
        items: { enum: ['EPIC', 'TASK', 'BUG'] },
        default: [],
      },
    },
  },
  defaultParams: {
    dateRange: { from: defaultFromDate(), to: defaultToDate() },
    scope: { spaceUuids: [], projectUuids: [] },
    assignees: { assigneeUuids: [], includeUnassigned: false },
    taskTypes: [],
  },

  async run(params, ctx): Promise<ReportResult> {
    const from = params.dateRange.from;
    const to = params.dateRange.to;
    const spaceUuids = params.scope?.spaceUuids ?? [];
    const projectUuids = params.scope?.projectUuids ?? [];
    const assigneeUuids = params.assignees?.assigneeUuids ?? [];
    const includeUnassigned = params.assignees?.includeUnassigned ?? false;
    const taskTypes = params.taskTypes ?? [];

    // Cycle start = earliest status_log entry for the task (first transition out of TODO).
    // Falls back to task.created_at when there are no transitions.
    // Cycle end = deployed_at if set, else updated_at (the timestamp the task became DONE).
    const qb = ctx.dataSource
      .createQueryBuilder()
      .select([
        't.uuid AS uuid',
        `'TASK-' || t.task_number AS taskKey`,
        't.title AS title',
        'p.name AS project',
        `TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS assignee`,
        'COALESCE(sl.first_change, t.created_at) AS "startedAt"',
        'COALESCE(t.deployed_at, t.updated_at) AS "completedAt"',
        `EXTRACT(EPOCH FROM (COALESCE(t.deployed_at, t.updated_at) - COALESCE(sl.first_change, t.created_at))) / 3600 AS "cycleHours"`,
      ])
      .from('task', 't')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .leftJoin('space', 's', 's.id = p.space_id')
      .leftJoin('user', 'u', 'u.id = t.assignee_id')
      .leftJoin(
        '(SELECT task_id, MIN(changed_at) AS first_change FROM task_status_log GROUP BY task_id)',
        'sl',
        'sl.task_id = t.id',
      )
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere('t.overall_status = :done', { done: TaskOverallStatus.Done })
      .andWhere(`COALESCE(t.deployed_at, t.updated_at) >= :from::date`, { from })
      .andWhere(`COALESCE(t.deployed_at, t.updated_at) < (:to::date + INTERVAL '1 day')`, { to });

    if (taskTypes.length > 0) qb.andWhere('t.type IN (:...taskTypes)', { taskTypes });
    if (spaceUuids.length > 0) qb.andWhere('s.uuid IN (:...spaceUuids)', { spaceUuids });
    if (projectUuids.length > 0) qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });
    if (assigneeUuids.length > 0 && includeUnassigned) {
      qb.andWhere('(u.uuid IN (:...assigneeUuids) OR t.assignee_id IS NULL)', { assigneeUuids });
    } else if (assigneeUuids.length > 0) {
      qb.andWhere('u.uuid IN (:...assigneeUuids)', { assigneeUuids });
    } else if (!includeUnassigned) {
      qb.andWhere('t.assignee_id IS NOT NULL');
    }

    qb.orderBy('"cycleHours"', 'DESC').limit(1000);

    const rawRows = await qb.getRawMany<{
      uuid: string;
      taskkey: string;
      title: string;
      project: string;
      assignee: string | null;
      startedAt: Date;
      completedAt: Date;
      cycleHours: string | number;
    }>();

    const rows: Row[] = rawRows.map((r) => ({
      uuid: r.uuid,
      taskKey: r.taskkey,
      title: r.title,
      project: r.project,
      assignee: r.assignee && r.assignee.length > 0 ? r.assignee : null,
      startedAt: r.startedAt,
      completedAt: r.completedAt,
      cycleHours: Math.max(0, Number(r.cycleHours)),
    }));

    const hours = rows.map((r) => r.cycleHours).sort((a, b) => a - b);
    const p50 = percentile(hours, 50);
    const p75 = percentile(hours, 75);
    const p95 = percentile(hours, 95);
    const avg = hours.length ? hours.reduce((s, h) => s + h, 0) / hours.length : 0;

    return {
      key: 'cycle-time',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'table',
      columns: COLUMNS,
      rows: rows as unknown as Array<Record<string, unknown>>,
      summary: {
        completed: rows.length,
        avgHours: round1(avg),
        p50Hours: round1(p50),
        p75Hours: round1(p75),
        p95Hours: round1(p95),
      },
      meta: {
        totalCount: rows.length,
        durationMs: 0,
        truncated: rows.length === 1000,
      },
    };
  },
};

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function defaultFromDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toISOString().slice(0, 10);
}

function defaultToDate(): string {
  return new Date().toISOString().slice(0, 10);
}

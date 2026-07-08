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

export interface EstimateAccuracyParams extends Record<string, unknown> {
  dateRange: DateRangeParams;
  scope?: ScopeParams;
  assignees?: AssigneeFilterParams;
}

const COLUMNS: ReportColumn[] = [
  { key: 'taskKey', label: 'Task', type: 'string' },
  { key: 'title', label: 'Title', type: 'string' },
  { key: 'project', label: 'Project', type: 'string' },
  { key: 'assignee', label: 'Assignee', type: 'user' },
  { key: 'estimatedHours', label: 'Estimated', type: 'duration' },
  { key: 'actualHours', label: 'Actual', type: 'duration' },
  { key: 'ratio', label: 'Actual / Est', type: 'string' },
  { key: 'verdict', label: 'Verdict', type: 'badge' },
];

interface Row {
  uuid: string;
  taskKey: string;
  title: string;
  project: string;
  assignee: string | null;
  estimatedHours: number;
  actualHours: number;
  ratio: string;
  verdict: 'On track' | 'Over' | 'Under' | '—';
}

export const estimateAccuracyDefinition: ReportDefinition<EstimateAccuracyParams> = {
  key: 'estimate-accuracy',
  name: 'Estimate Accuracy',
  description:
    'For each completed task with an estimate and logged time, the ratio of actual to estimated effort. Helps spot under/over-estimation patterns per assignee.',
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
    },
  },
  defaultParams: {
    dateRange: { from: defaultFromDate(), to: defaultToDate() },
    scope: { spaceUuids: [], projectUuids: [] },
    assignees: { assigneeUuids: [], includeUnassigned: false },
  },

  async run(params, ctx): Promise<ReportResult> {
    const from = params.dateRange.from;
    const to = params.dateRange.to;
    const spaceUuids = params.scope?.spaceUuids ?? [];
    const projectUuids = params.scope?.projectUuids ?? [];
    const assigneeUuids = params.assignees?.assigneeUuids ?? [];
    const includeUnassigned = params.assignees?.includeUnassigned ?? false;

    const qb = ctx.dataSource
      .createQueryBuilder()
      .select([
        't.uuid AS uuid',
        `'TASK-' || t.task_number AS taskKey`,
        't.title AS title',
        'p.name AS project',
        `TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS assignee`,
        't.estimated_total_minutes AS "estMinutes"',
        'COALESCE(te.actual_minutes, 0) AS "actualMinutes"',
      ])
      .from('task', 't')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .leftJoin('space', 's', 's.id = p.space_id')
      .leftJoin('user', 'u', 'u.id = t.assignee_id')
      .leftJoin(
        '(SELECT task_id, SUM(duration_minutes) AS actual_minutes FROM time_entry WHERE duration_minutes IS NOT NULL GROUP BY task_id)',
        'te',
        'te.task_id = t.id',
      )
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere('t.overall_status = :done', { done: TaskOverallStatus.Done })
      .andWhere('t.estimated_total_minutes > 0')
      .andWhere('te.actual_minutes IS NOT NULL')
      .andWhere(`COALESCE(t.deployed_at, t.updated_at) >= :from::date`, { from })
      .andWhere(`COALESCE(t.deployed_at, t.updated_at) < (:to::date + INTERVAL '1 day')`, { to });

    if (spaceUuids.length > 0) qb.andWhere('s.uuid IN (:...spaceUuids)', { spaceUuids });
    if (projectUuids.length > 0) qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });
    if (assigneeUuids.length > 0 && includeUnassigned) {
      qb.andWhere('(u.uuid IN (:...assigneeUuids) OR t.assignee_id IS NULL)', { assigneeUuids });
    } else if (assigneeUuids.length > 0) {
      qb.andWhere('u.uuid IN (:...assigneeUuids)', { assigneeUuids });
    } else if (!includeUnassigned) {
      qb.andWhere('t.assignee_id IS NOT NULL');
    }

    qb.orderBy('"actualMinutes"', 'DESC').limit(1000);

    const rawRows = await qb.getRawMany<{
      uuid: string;
      taskkey: string;
      title: string;
      project: string;
      assignee: string | null;
      estMinutes: string | number;
      actualMinutes: string | number;
    }>();

    const rows: Row[] = rawRows.map((r) => {
      const estimatedHours = round1(Number(r.estMinutes) / 60);
      const actualHours = round1(Number(r.actualMinutes) / 60);
      const ratioNum = estimatedHours === 0 ? 0 : actualHours / estimatedHours;
      const verdict = verdictFor(ratioNum);
      return {
        uuid: r.uuid,
        taskKey: r.taskkey,
        title: r.title,
        project: r.project,
        assignee: r.assignee && r.assignee.length > 0 ? r.assignee : null,
        estimatedHours,
        actualHours,
        ratio: estimatedHours === 0 ? '—' : `${(ratioNum * 100).toFixed(0)}%`,
        verdict,
      };
    });

    const ratios = rows
      .filter((r) => r.estimatedHours > 0)
      .map((r) => r.actualHours / r.estimatedHours);
    const avgRatio = ratios.length === 0 ? 0 : ratios.reduce((s, r) => s + r, 0) / ratios.length;
    const onTrack = rows.filter((r) => r.verdict === 'On track').length;
    const over = rows.filter((r) => r.verdict === 'Over').length;
    const under = rows.filter((r) => r.verdict === 'Under').length;

    return {
      key: 'estimate-accuracy',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'table',
      columns: COLUMNS,
      rows: rows as unknown as Array<Record<string, unknown>>,
      summary: {
        completed: rows.length,
        onTrack,
        over,
        under,
        avgRatio: ratios.length === 0 ? '—' : `${Math.round(avgRatio * 100)}%`,
      },
      meta: {
        totalCount: rows.length,
        durationMs: 0,
        truncated: rows.length === 1000,
      },
    };
  },
};

function verdictFor(ratio: number): Row['verdict'] {
  if (!Number.isFinite(ratio) || ratio === 0) return '—';
  if (ratio < 0.7) return 'Under';
  if (ratio > 1.3) return 'Over';
  return 'On track';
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

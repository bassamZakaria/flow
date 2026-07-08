import {
  DATE_RANGE_FRAGMENT,
  DateRangeParams,
  SCOPE_FRAGMENT,
  ScopeParams,
} from './shared/param-fragments';
import type { ReportColumn, ReportDefinition, ReportResult } from './types';

export interface TimeInStatusParams extends Record<string, unknown> {
  dateRange: DateRangeParams;
  scope?: ScopeParams;
  taskTypes?: Array<'EPIC' | 'TASK' | 'BUG'>;
}

const COLUMNS: ReportColumn[] = [
  { key: 'stepName', label: 'Step', type: 'string' },
  { key: 'phaseName', label: 'Phase', type: 'string' },
  { key: 'visits', label: 'Visits', type: 'number' },
  { key: 'avgHours', label: 'Avg', type: 'duration' },
  { key: 'medianHours', label: 'Median', type: 'duration' },
  { key: 'maxHours', label: 'Max', type: 'duration' },
];

interface Row {
  stepName: string;
  phaseName: string;
  visits: number;
  avgHours: number;
  medianHours: number;
  maxHours: number;
}

export const timeInStatusDefinition: ReportDefinition<TimeInStatusParams> = {
  key: 'time-in-status',
  name: 'Time in Status',
  description:
    'How long tasks dwell in each workflow step. Pinpoints the slowest stages so squad leads can target process improvements.',
  category: 'cycle',
  defaultView: 'table',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['dateRange'],
    properties: {
      dateRange: DATE_RANGE_FRAGMENT,
      scope: SCOPE_FRAGMENT,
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
    taskTypes: [],
  },

  async run(params, ctx): Promise<ReportResult> {
    const from = params.dateRange.from;
    const to = params.dateRange.to;
    const spaceUuids = params.scope?.spaceUuids ?? [];
    const projectUuids = params.scope?.projectUuids ?? [];
    const taskTypes = params.taskTypes ?? [];

    // Aggregate dwell-times keyed by the step the task LEFT (from_workflow_step_id).
    // duration_minutes is set by the lifecycle service when a transition happens.
    const qb = ctx.dataSource
      .createQueryBuilder()
      .select([
        'ws.name AS "stepName"',
        `COALESCE(wp.name, '—') AS "phaseName"`,
        'COUNT(*)::int AS visits',
        'AVG(sl.duration_minutes)::float AS "avgMinutes"',
        `(percentile_cont(0.5) WITHIN GROUP (ORDER BY sl.duration_minutes))::float AS "medianMinutes"`,
        'MAX(sl.duration_minutes) AS "maxMinutes"',
      ])
      .from('task_status_log', 'sl')
      .innerJoin('task', 't', 't.id = sl.task_id')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .leftJoin('space', 's', 's.id = p.space_id')
      .innerJoin('workflow_step', 'ws', 'ws.id = sl.from_workflow_step_id')
      .leftJoin('workflow_phase', 'wp', 'wp.id = ws.workflow_phase_id')
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere('sl.duration_minutes IS NOT NULL')
      .andWhere('sl.duration_minutes > 0')
      .andWhere('sl.from_workflow_step_id IS NOT NULL')
      .andWhere('sl.changed_at >= :from::date', { from })
      .andWhere(`sl.changed_at < (:to::date + INTERVAL '1 day')`, { to });

    if (taskTypes.length > 0) qb.andWhere('t.type IN (:...taskTypes)', { taskTypes });
    if (spaceUuids.length > 0) qb.andWhere('s.uuid IN (:...spaceUuids)', { spaceUuids });
    if (projectUuids.length > 0) qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });

    qb.groupBy('ws.name').addGroupBy('wp.name').orderBy('"avgMinutes"', 'DESC');

    const rawRows = await qb.getRawMany<{
      stepName: string;
      phaseName: string;
      visits: number;
      avgMinutes: string | number;
      medianMinutes: string | number | null;
      maxMinutes: string | number | null;
    }>();

    const rows: Row[] = rawRows.map((r) => ({
      stepName: r.stepName,
      phaseName: r.phaseName,
      visits: Number(r.visits),
      avgHours: minToHours(r.avgMinutes),
      medianHours: minToHours(r.medianMinutes),
      maxHours: minToHours(r.maxMinutes),
    }));

    const totalVisits = rows.reduce((s, r) => s + r.visits, 0);
    const slowestStep = rows.length > 0 ? rows[0].stepName : '—';
    const slowestAvg = rows.length > 0 ? rows[0].avgHours : 0;

    return {
      key: 'time-in-status',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'table',
      columns: COLUMNS,
      rows: rows as unknown as Array<Record<string, unknown>>,
      summary: {
        steps: rows.length,
        totalTransitions: totalVisits,
        slowestStep,
        slowestAvgHours: slowestAvg,
      },
      meta: {
        totalCount: rows.length,
        durationMs: 0,
      },
    };
  },
};

function minToHours(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const minutes = Number(value);
  if (!Number.isFinite(minutes)) return 0;
  return Math.round((minutes / 60) * 10) / 10;
}

function defaultFromDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toISOString().slice(0, 10);
}

function defaultToDate(): string {
  return new Date().toISOString().slice(0, 10);
}

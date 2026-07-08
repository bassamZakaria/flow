import { TaskOverallStatus } from '@/common/enums/domain.enums';
import {
  DATE_RANGE_FRAGMENT,
  DateRangeParams,
  SCOPE_FRAGMENT,
  ScopeParams,
} from './shared/param-fragments';
import type { ReportColumn, ReportDefinition, ReportResult } from './types';

export interface FlowEfficiencyParams extends Record<string, unknown> {
  dateRange: DateRangeParams;
  scope?: ScopeParams;
}

const COLUMNS: ReportColumn[] = [
  { key: 'taskKey', label: 'Task', type: 'string' },
  { key: 'title', label: 'Title', type: 'string' },
  { key: 'project', label: 'Project', type: 'string' },
  { key: 'cycleHours', label: 'Cycle', type: 'duration' },
  { key: 'activeHours', label: 'Active', type: 'duration' },
  { key: 'efficiencyPct', label: 'Efficiency', type: 'string' },
];

interface Row {
  uuid: string;
  taskKey: string;
  title: string;
  project: string;
  cycleHours: number;
  activeHours: number;
  efficiencyPct: string;
}

export const flowEfficiencyDefinition: ReportDefinition<FlowEfficiencyParams> = {
  key: 'flow-efficiency',
  name: 'Flow Efficiency',
  description:
    'For each completed task in range, how much of its end-to-end cycle was active work vs waiting. Active = sum of logged time entries; cycle = creation → completion.',
  category: 'cycle',
  defaultView: 'table',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['dateRange'],
    properties: {
      dateRange: DATE_RANGE_FRAGMENT,
      scope: SCOPE_FRAGMENT,
    },
  },
  defaultParams: {
    dateRange: { from: defaultFromDate(), to: defaultToDate() },
    scope: { spaceUuids: [], projectUuids: [] },
  },

  async run(params, ctx): Promise<ReportResult> {
    const from = params.dateRange.from;
    const to = params.dateRange.to;
    const spaceUuids = params.scope?.spaceUuids ?? [];
    const projectUuids = params.scope?.projectUuids ?? [];

    const qb = ctx.dataSource
      .createQueryBuilder()
      .select([
        't.uuid AS uuid',
        `'TASK-' || t.task_number AS taskKey`,
        't.title AS title',
        'p.name AS project',
        `EXTRACT(EPOCH FROM (COALESCE(t.deployed_at, t.updated_at) - t.created_at)) / 3600 AS "cycleHours"`,
        'COALESCE(te.active_minutes, 0) / 60.0 AS "activeHours"',
      ])
      .from('task', 't')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .leftJoin('space', 's', 's.id = p.space_id')
      .leftJoin(
        '(SELECT task_id, SUM(duration_minutes) AS active_minutes FROM time_entry WHERE duration_minutes IS NOT NULL GROUP BY task_id)',
        'te',
        'te.task_id = t.id',
      )
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere('t.overall_status = :done', { done: TaskOverallStatus.Done })
      .andWhere(`COALESCE(t.deployed_at, t.updated_at) >= :from::date`, { from })
      .andWhere(`COALESCE(t.deployed_at, t.updated_at) < (:to::date + INTERVAL '1 day')`, { to });

    if (spaceUuids.length > 0) qb.andWhere('s.uuid IN (:...spaceUuids)', { spaceUuids });
    if (projectUuids.length > 0) qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });

    qb.orderBy('"cycleHours"', 'DESC').limit(1000);

    const rawRows = await qb.getRawMany<{
      uuid: string;
      taskkey: string;
      title: string;
      project: string;
      cycleHours: string | number;
      activeHours: string | number;
    }>();

    const rows: Row[] = rawRows.map((r) => {
      const cycleHours = Math.max(0, Number(r.cycleHours));
      const activeHours = Math.max(0, Number(r.activeHours));
      const eff = cycleHours === 0 ? 0 : Math.min(1, activeHours / cycleHours);
      return {
        uuid: r.uuid,
        taskKey: r.taskkey,
        title: r.title,
        project: r.project,
        cycleHours: round1(cycleHours),
        activeHours: round1(activeHours),
        efficiencyPct: cycleHours === 0 ? '—' : `${Math.round(eff * 100)}%`,
      };
    });

    const totalCycle = rows.reduce((s, r) => s + r.cycleHours, 0);
    const totalActive = rows.reduce((s, r) => s + r.activeHours, 0);
    const overallPct =
      totalCycle === 0 ? 0 : Math.round(Math.min(1, totalActive / totalCycle) * 100);
    const tasksWithLoggedTime = rows.filter((r) => r.activeHours > 0).length;

    return {
      key: 'flow-efficiency',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'table',
      columns: COLUMNS,
      rows: rows as unknown as Array<Record<string, unknown>>,
      summary: {
        completed: rows.length,
        tasksWithLoggedTime,
        totalCycleHours: round1(totalCycle),
        totalActiveHours: round1(totalActive),
        overallEfficiency: totalCycle === 0 ? '—' : `${overallPct}%`,
      },
      meta: {
        totalCount: rows.length,
        durationMs: 0,
        truncated: rows.length === 1000,
      },
    };
  },
};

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

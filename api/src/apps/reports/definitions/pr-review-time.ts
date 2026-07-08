import {
  DATE_RANGE_FRAGMENT,
  DateRangeParams,
} from './shared/param-fragments';
import type { ReportColumn, ReportDefinition, ReportResult } from './types';

export interface PrReviewTimeParams extends Record<string, unknown> {
  dateRange: DateRangeParams;
  repos?: string[];
  authors?: string[];
}

const COLUMNS: ReportColumn[] = [
  { key: 'taskKey', label: 'Task', type: 'string' },
  { key: 'title', label: 'PR Title', type: 'string' },
  { key: 'repo', label: 'Repo', type: 'string' },
  { key: 'author', label: 'Author', type: 'user' },
  { key: 'openedAt', label: 'Opened', type: 'date' },
  { key: 'mergedAt', label: 'Merged', type: 'date' },
  { key: 'mergeHours', label: 'Time to merge', type: 'duration' },
];

interface Row {
  uuid: string;
  taskKey: string;
  title: string;
  repo: string;
  author: string | null;
  openedAt: Date;
  mergedAt: Date;
  mergeHours: number;
}

export const prReviewTimeDefinition: ReportDefinition<PrReviewTimeParams> = {
  key: 'pr-review-time',
  name: 'PR Review Time',
  description:
    'Time from PR open to merge for PRs merged in the date range. Captures the review/feedback latency that bottlenecks delivery.',
  category: 'cycle',
  defaultView: 'table',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['dateRange'],
    properties: {
      dateRange: DATE_RANGE_FRAGMENT,
      repos: { type: 'array', items: { type: 'string' }, default: [] },
      authors: { type: 'array', items: { type: 'string' }, default: [] },
    },
  },
  defaultParams: {
    dateRange: { from: defaultFromDate(), to: defaultToDate() },
    repos: [],
    authors: [],
  },

  async run(params, ctx): Promise<ReportResult> {
    const from = params.dateRange.from;
    const to = params.dateRange.to;
    const repos = params.repos ?? [];
    const authors = params.authors ?? [];

    const qb = ctx.dataSource
      .createQueryBuilder()
      .select([
        'pr.uuid AS uuid',
        `'TASK-' || t.task_number AS taskKey`,
        'pr.title AS title',
        'pr.repo AS repo',
        'pr.author AS author',
        'pr.created_at AS "openedAt"',
        'pr.merged_at AS "mergedAt"',
        `EXTRACT(EPOCH FROM (pr.merged_at - pr.created_at)) / 3600 AS "mergeHours"`,
      ])
      .from('task_pull_request', 'pr')
      .innerJoin('task', 't', 't.id = pr.task_id')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere(`pr.status = 'MERGED'`)
      .andWhere('pr.merged_at IS NOT NULL')
      .andWhere('pr.merged_at >= :from::date', { from })
      .andWhere(`pr.merged_at < (:to::date + INTERVAL '1 day')`, { to });

    if (repos.length > 0) qb.andWhere('pr.repo IN (:...repos)', { repos });
    if (authors.length > 0) qb.andWhere('pr.author IN (:...authors)', { authors });

    qb.orderBy('"mergeHours"', 'DESC').limit(1000);

    const rawRows = await qb.getRawMany<{
      uuid: string;
      taskkey: string;
      title: string | null;
      repo: string;
      author: string | null;
      openedAt: Date;
      mergedAt: Date;
      mergeHours: string | number;
    }>();

    const rows: Row[] = rawRows.map((r) => ({
      uuid: r.uuid,
      taskKey: r.taskkey,
      title: r.title ?? '—',
      repo: r.repo,
      author: r.author,
      openedAt: r.openedAt,
      mergedAt: r.mergedAt,
      mergeHours: Math.max(0, Number(r.mergeHours)),
    }));

    const sorted = rows.map((r) => r.mergeHours).sort((a, b) => a - b);
    const p50 = percentile(sorted, 50);
    const p95 = percentile(sorted, 95);
    const avg = sorted.length ? sorted.reduce((s, h) => s + h, 0) / sorted.length : 0;

    return {
      key: 'pr-review-time',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'table',
      columns: COLUMNS,
      rows: rows as unknown as Array<Record<string, unknown>>,
      summary: {
        merged: rows.length,
        avgHours: round1(avg),
        p50Hours: round1(p50),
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

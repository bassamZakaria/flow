import type { ReportColumn, ReportDefinition, ReportResult } from './types';

export interface PrAgingParams extends Record<string, unknown> {
  thresholdHours: number;
  repos?: string[];
  authors?: string[];
}

const COLUMNS: ReportColumn[] = [
  { key: 'taskKey', label: 'Task', type: 'string' },
  { key: 'title', label: 'PR Title', type: 'string' },
  { key: 'repo', label: 'Repo', type: 'string' },
  { key: 'number', label: 'PR #', type: 'number' },
  { key: 'author', label: 'Author', type: 'user' },
  { key: 'ageHours', label: 'Age', type: 'duration' },
  { key: 'url', label: 'URL', type: 'string' },
];

interface Row {
  uuid: string;
  taskKey: string;
  title: string;
  repo: string;
  number: number;
  author: string | null;
  ageHours: number;
  url: string;
}

export const prAgingDefinition: ReportDefinition<PrAgingParams> = {
  key: 'pr-aging',
  name: 'Aging Open PRs',
  description:
    'Open pull requests linked to tasks that have been waiting beyond the threshold without merge. The longer a PR sits, the more rebase pain it accumulates.',
  category: 'cycle',
  defaultView: 'table',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['thresholdHours'],
    properties: {
      thresholdHours: { type: 'number', minimum: 1, default: 48 },
      repos: { type: 'array', items: { type: 'string' }, default: [] },
      authors: { type: 'array', items: { type: 'string' }, default: [] },
    },
  },
  defaultParams: {
    thresholdHours: 48,
    repos: [],
    authors: [],
  },

  async run(params, ctx): Promise<ReportResult> {
    const threshold = Math.max(1, Number(params.thresholdHours ?? 48));
    const repos = params.repos ?? [];
    const authors = params.authors ?? [];

    const qb = ctx.dataSource
      .createQueryBuilder()
      .select([
        'pr.uuid AS uuid',
        `'TASK-' || t.task_number AS taskKey`,
        'pr.title AS title',
        'pr.repo AS repo',
        'pr.number AS number',
        'pr.author AS author',
        'pr.url AS url',
        `EXTRACT(EPOCH FROM (now() - pr.created_at)) / 3600 AS "ageHours"`,
      ])
      .from('task_pull_request', 'pr')
      .innerJoin('task', 't', 't.id = pr.task_id')
      .innerJoin('project', 'p', 'p.id = t.project_id')
      .where('p.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere(`pr.status = 'OPEN'`)
      .andWhere(`pr.created_at < (now() - (:hours::text || ' hours')::interval)`, {
        hours: threshold,
      });

    if (repos.length > 0) qb.andWhere('pr.repo IN (:...repos)', { repos });
    if (authors.length > 0) qb.andWhere('pr.author IN (:...authors)', { authors });

    qb.orderBy('"ageHours"', 'DESC').limit(500);

    const rawRows = await qb.getRawMany<{
      uuid: string;
      taskkey: string;
      title: string | null;
      repo: string;
      number: number;
      author: string | null;
      url: string;
      ageHours: string | number;
    }>();

    const rows: Row[] = rawRows.map((r) => ({
      uuid: r.uuid,
      taskKey: r.taskkey,
      title: r.title ?? `PR #${r.number}`,
      repo: r.repo,
      number: Number(r.number),
      author: r.author,
      ageHours: Number(r.ageHours),
      url: r.url,
    }));

    const ages = rows.map((r) => r.ageHours);
    const breached2x = ages.filter((h) => h >= threshold * 2).length;
    const oldestHours = ages.length ? Math.max(...ages) : 0;

    return {
      key: 'pr-aging',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'table',
      columns: COLUMNS,
      rows: rows as unknown as Array<Record<string, unknown>>,
      summary: {
        total: rows.length,
        thresholdHours: threshold,
        breached2x,
        oldestHours: Math.round(oldestHours * 10) / 10,
      },
      meta: {
        totalCount: rows.length,
        durationMs: 0,
        truncated: rows.length === 500,
      },
    };
  },
};

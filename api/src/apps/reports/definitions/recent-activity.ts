import { ActivityAction } from '@/common/enums/domain.enums';
import {
  DATE_RANGE_FRAGMENT,
  DateRangeParams,
  SCOPE_FRAGMENT,
  ScopeParams,
} from './shared/param-fragments';
import type { ReportColumn, ReportDefinition, ReportResult } from './types';

export interface RecentActivityParams extends Record<string, unknown> {
  dateRange: DateRangeParams;
  scope?: ScopeParams;
  actorUuids?: string[];
  actions?: ActivityAction[];
  entityTypes?: string[];
}

const COLUMNS: ReportColumn[] = [
  { key: 'occurredAt', label: 'When', type: 'date' },
  { key: 'actor', label: 'Actor', type: 'user' },
  { key: 'action', label: 'Action', type: 'badge' },
  { key: 'entityType', label: 'Entity', type: 'string' },
  { key: 'entityId', label: 'Entity ID', type: 'number' },
  { key: 'oldValue', label: 'From', type: 'string' },
  { key: 'newValue', label: 'To', type: 'string' },
];

interface Row {
  uuid: string;
  occurredAt: Date;
  actor: string | null;
  action: string;
  entityType: string;
  entityId: number;
  oldValue: string | null;
  newValue: string | null;
}

export const recentActivityDefinition: ReportDefinition<RecentActivityParams> = {
  key: 'recent-activity',
  name: 'Recent Activity',
  description:
    'Workspace-wide audit feed for the selected window. Filter by actor, action, or entity type to follow specific changes.',
  category: 'flow',
  defaultView: 'table',
  paramsSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['dateRange'],
    properties: {
      dateRange: DATE_RANGE_FRAGMENT,
      scope: SCOPE_FRAGMENT,
      actorUuids: { type: 'array', items: { type: 'string', format: 'uuid' }, default: [] },
      actions: { type: 'array', items: { enum: Object.values(ActivityAction) }, default: [] },
      // No entity-type enum exists; values stay parameterized, never interpolated.
      entityTypes: { type: 'array', items: { type: 'string' }, default: [] },
    },
  },
  defaultParams: {
    dateRange: { from: defaultFromDate(), to: defaultToDate() },
    scope: { spaceUuids: [], projectUuids: [] },
    actorUuids: [],
    actions: [],
    entityTypes: [],
  },

  async run(params, ctx): Promise<ReportResult> {
    const from = params.dateRange.from;
    const to = params.dateRange.to;
    const projectUuids = params.scope?.projectUuids ?? [];
    const actorUuids = params.actorUuids ?? [];
    const actions = (params.actions ?? []) as string[];
    const entityTypes = (params.entityTypes ?? []) as string[];

    const qb = ctx.dataSource
      .createQueryBuilder()
      .select([
        'al.uuid AS uuid',
        'al.created_at AS "occurredAt"',
        `TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS actor`,
        'al.action AS action',
        'al.entity_type AS "entityType"',
        'al.entity_id AS "entityId"',
        'al.old_value AS "oldValue"',
        'al.new_value AS "newValue"',
      ])
      .from('activity_log', 'al')
      .leftJoin('user', 'u', 'u.id = al.actor_id')
      .leftJoin('project', 'p', 'p.id = al.project_id')
      .where('al.workspace_id = :workspaceId', { workspaceId: ctx.workspaceId })
      .andWhere('al.created_at >= :from::date', { from })
      .andWhere(`al.created_at < (:to::date + INTERVAL '1 day')`, { to })
      .andWhere('(p.id IS NULL OR p.deleted_at IS NULL)');

    if (projectUuids.length > 0) {
      qb.andWhere('p.uuid IN (:...projectUuids)', { projectUuids });
    }
    if (actorUuids.length > 0) qb.andWhere('u.uuid IN (:...actorUuids)', { actorUuids });
    if (actions.length > 0) qb.andWhere('al.action IN (:...actions)', { actions });
    if (entityTypes.length > 0) qb.andWhere('al.entity_type IN (:...entityTypes)', { entityTypes });

    qb.orderBy('al.created_at', 'DESC').limit(1000);

    const rawRows = await qb.getRawMany<{
      uuid: string;
      occurredAt: Date;
      actor: string | null;
      action: string;
      entityType: string;
      entityId: number;
      oldValue: string | null;
      newValue: string | null;
    }>();

    const rows: Row[] = rawRows.map((r) => ({
      uuid: r.uuid,
      occurredAt: r.occurredAt,
      actor: r.actor && r.actor.length > 0 ? r.actor : null,
      action: r.action,
      entityType: r.entityType,
      entityId: Number(r.entityId),
      oldValue: r.oldValue,
      newValue: r.newValue,
    }));

    const byAction = new Map<string, number>();
    for (const r of rows) {
      byAction.set(r.action, (byAction.get(r.action) ?? 0) + 1);
    }

    return {
      key: 'recent-activity',
      generatedAt: new Date().toISOString(),
      params,
      shape: 'table',
      columns: COLUMNS,
      rows: rows as unknown as Array<Record<string, unknown>>,
      summary: {
        events: rows.length,
        distinctActors: new Set(rows.map((r) => r.actor).filter(Boolean)).size,
        topAction: Array.from(byAction.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—',
      },
      meta: {
        totalCount: rows.length,
        durationMs: 0,
        truncated: rows.length === 1000,
      },
    };
  },
};

function defaultFromDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  return d.toISOString().slice(0, 10);
}

function defaultToDate(): string {
  return new Date().toISOString().slice(0, 10);
}

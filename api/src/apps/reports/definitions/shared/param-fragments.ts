/**
 * Reusable JSON-schema fragments composed into per-report `paramsSchema` definitions.
 * Adding a new shared fragment? Export it both as a TypeScript type and a JSON-schema
 * sub-tree so report definitions and frontend forms stay in sync.
 */

export const SCOPE_FRAGMENT = {
  type: 'object',
  additionalProperties: false,
  properties: {
    spaceUuids: { type: 'array', items: { type: 'string', format: 'uuid' }, default: [] },
    projectUuids: { type: 'array', items: { type: 'string', format: 'uuid' }, default: [] },
  },
} as const;

export const ASSIGNEE_FILTER_FRAGMENT = {
  type: 'object',
  additionalProperties: false,
  properties: {
    assigneeUuids: { type: 'array', items: { type: 'string', format: 'uuid' }, default: [] },
    includeUnassigned: { type: 'boolean', default: true },
  },
} as const;

export const PRIORITY_FRAGMENT = {
  type: 'array',
  items: { enum: ['URGENT', 'HIGH', 'MEDIUM', 'LOW', 'NONE'] },
  default: [],
} as const;

export const DATE_RANGE_FRAGMENT = {
  type: 'object',
  required: ['from', 'to'],
  additionalProperties: false,
  properties: {
    from: { type: 'string', format: 'date' },
    to: { type: 'string', format: 'date' },
  },
} as const;

export const GRANULARITY_FRAGMENT = {
  enum: ['day', 'week', 'month'],
  default: 'day',
} as const;

export type ScopeParams = {
  spaceUuids?: string[];
  projectUuids?: string[];
};

export type AssigneeFilterParams = {
  assigneeUuids?: string[];
  includeUnassigned?: boolean;
};

export type PriorityFilterParams = Array<'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE'>;

export type DateRangeParams = { from: string; to: string };

export type GranularityParams = 'day' | 'week' | 'month';

const SQL_TRUNC: Record<GranularityParams, 'day' | 'week' | 'month'> = {
  day: 'day',
  week: 'week',
  month: 'month',
};

/**
 * Whitelist mapping for values interpolated into date_trunc()/interval SQL.
 * Throws instead of defaulting: a fallthrough here would silently accept an
 * unvalidated value at the one place it must never be accepted.
 */
export function sqlTruncFor(g: GranularityParams): 'day' | 'week' | 'month' {
  if (!Object.hasOwn(SQL_TRUNC, g)) throw new Error(`Invalid granularity: ${String(g)}`);
  return SQL_TRUNC[g];
}

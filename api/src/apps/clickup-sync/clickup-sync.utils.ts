import { TaskOverallStatus, TaskPriority, TaskType } from '@/common/enums/domain.enums';
import type { ClickupSyncSnapshot } from '@/data-service/entities/clickup-sync/clickup-sync-state.entity';
import type { ClickupFieldDiff } from '@/data-service/entities/clickup-sync/clickup-sync-conflict.entity';
import type { CuCustomField } from './clickup-api.client';

export interface FlowCustomField {
  name: string;
  value: string;
}

const TYPE_MAP: Record<string, TaskOverallStatus> = {
  open: TaskOverallStatus.Todo,
  custom: TaskOverallStatus.Active,
  done: TaskOverallStatus.Done,
  closed: TaskOverallStatus.Cancelled,
};

export function mapClickupStatus(
  status: { status: string; type: string } | undefined,
  overrides: Record<string, TaskOverallStatus>,
): TaskOverallStatus {
  if (!status) return TaskOverallStatus.Todo;
  const override = overrides[status.status.toLowerCase()];
  if (override) return override;
  return TYPE_MAP[status.type] ?? TaskOverallStatus.Todo;
}

const PRIORITY_MAP: Record<string, TaskPriority> = {
  urgent: TaskPriority.Urgent,
  high: TaskPriority.High,
  normal: TaskPriority.Medium,
  low: TaskPriority.Low,
};

export function mapClickupPriority(p: string | undefined | null): TaskPriority {
  return (p && PRIORITY_MAP[p.toLowerCase()]) || TaskPriority.None;
}

export function msToDate(ms: string | number | null | undefined): Date | null {
  if (ms === null || ms === undefined || ms === '') return null;
  const n = typeof ms === 'string' ? Number(ms) : ms;
  return Number.isFinite(n) ? new Date(n) : null;
}

export function msToMinutes(ms: number | null | undefined): number {
  return ms ? Math.round(ms / 60000) : 0;
}

const FIELDS: Array<keyof ClickupSyncSnapshot> = [
  'title',
  'description',
  'overallStatus',
  'priority',
  'startDate',
  'dueDate',
  'assigneeEmail',
  'estimatedTotalMinutes',
];

export function diffSnapshots(a: ClickupSyncSnapshot, b: ClickupSyncSnapshot): ClickupFieldDiff[] {
  const diffs: ClickupFieldDiff[] = [];
  for (const field of FIELDS) {
    const av = a[field] ?? null;
    const bv = b[field] ?? null;
    if (av !== bv) diffs.push({ field, flowValue: av, clickupValue: bv });
  }
  return diffs;
}

/** Collapse ClickUp's empty-ish description fields to null so they don't create phantom diffs. */
export function normalizeDescription(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed.length ? trimmed : null;
}

/**
 * Map a ClickUp task to Flow's fixed task type. Flow only has EPIC/TASK/BUG, so:
 * a task that is a parent of other synced tasks → EPIC; a "[bug]"/"bug" name → BUG; else TASK.
 */
export function deriveTaskType(
  cu: { id: string; name: string },
  parentIds: Set<string>,
): TaskType {
  if (parentIds.has(cu.id)) return TaskType.Epic;
  if (/\bbug\b/i.test(cu.name)) return TaskType.Bug;
  return TaskType.Task;
}

function isEmpty(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)
  );
}

/** Render a single ClickUp custom field's value as a display string, or null if empty. */
export function formatCustomFieldValue(field: CuCustomField): string | null {
  if (isEmpty(field.value)) return null;
  // Formula (and some computed) fields wrap the result: { value, calculation_state }.
  // Unwrap to the inner value so we never render raw "[object Object]".
  let value = field.value;
  if (
    field.type !== 'users' &&
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    'value' in (value as Record<string, unknown>)
  ) {
    value = (value as { value: unknown }).value;
    if (isEmpty(value)) return null;
  }
  // Any residual non-array object (e.g. an empty `{}` or an unrecognised shape)
  // can't be rendered as text — drop it rather than emit "[object Object]".
  if (field.type !== 'users' && typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return null;
  }
  const options = field.type_config?.options ?? [];
  const optionLabel = (opt: { name?: string; label?: string }) => opt.name ?? opt.label ?? '';

  switch (field.type) {
    case 'drop_down': {
      // value is the option's orderindex (number) or its id (string).
      const opt =
        options.find((o) => o.id === String(value)) ??
        options.find((o) => o.orderindex === Number(value));
      return opt ? optionLabel(opt) || null : String(value);
    }
    case 'labels':
    case 'multi_select': {
      const ids = (Array.isArray(value) ? value : [value]).map(String);
      const labels = ids
        .map((id) => {
          const opt = options.find((o) => o.id === id);
          return opt ? optionLabel(opt) : id;
        })
        .filter(Boolean);
      return labels.length ? labels.join(', ') : null;
    }
    case 'date': {
      const d = msToDate(value as string | number);
      return d ? d.toISOString().slice(0, 10) : null;
    }
    case 'checkbox':
      return value === true || value === 'true' ? 'Yes' : 'No';
    case 'users': {
      const arr = Array.isArray(value) ? value : [value];
      const names = arr
        .map((u) => (typeof u === 'object' && u ? (u as { username?: string; email?: string }).username ?? (u as { email?: string }).email : String(u)))
        .filter(Boolean);
      return names.length ? names.join(', ') : null;
    }
    case 'currency':
    case 'number':
    case 'formula':
      return String(value);
    default:
      // Already unwrapped above; only primitive-ish values remain. Guard against
      // any residual object so we never surface "[object Object]".
      return typeof value === 'object' ? null : String(value);
  }
}

/** Map all of a task's custom fields to Flow's compact display shape, dropping empties. */
export function mapClickupCustomFields(fields: CuCustomField[] | undefined): FlowCustomField[] {
  if (!fields?.length) return [];
  const out: FlowCustomField[] = [];
  for (const field of fields) {
    const value = formatCustomFieldValue(field);
    if (value !== null) out.push({ name: field.name, value });
  }
  return out;
}

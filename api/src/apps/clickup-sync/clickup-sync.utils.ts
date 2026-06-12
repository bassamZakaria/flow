import { TaskOverallStatus, TaskPriority } from '@/common/enums/domain.enums';
import type { ClickupSyncSnapshot } from '@/data-service/entities/clickup-sync/clickup-sync-state.entity';
import type { ClickupFieldDiff } from '@/data-service/entities/clickup-sync/clickup-sync-conflict.entity';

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

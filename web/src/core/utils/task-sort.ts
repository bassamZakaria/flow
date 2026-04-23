import type { Task } from '@/core/types/domain';
import type { SortOrder } from '@/core/types/view';

const PRIORITY_RANK: Record<string, number> = {
  URGENT: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
  NONE: 4,
};

const STATUS_RANK: Record<string, number> = {
  TODO: 0,
  ACTIVE: 1,
  DONE: 2,
  CANCELLED: 3,
};

function cmpNumber(a: number | null | undefined, b: number | null | undefined) {
  const av = a ?? Number.POSITIVE_INFINITY;
  const bv = b ?? Number.POSITIVE_INFINITY;
  return av === bv ? 0 : av < bv ? -1 : 1;
}

function cmpString(a: string | null | undefined, b: string | null | undefined) {
  return (a ?? '').localeCompare(b ?? '');
}

function cmpDate(a: string | null | undefined, b: string | null | undefined) {
  const av = a ? new Date(a).getTime() : Number.POSITIVE_INFINITY;
  const bv = b ? new Date(b).getTime() : Number.POSITIVE_INFINITY;
  return av === bv ? 0 : av < bv ? -1 : 1;
}

export function compareTasks(a: Task, b: Task, field: string): number {
  switch (field) {
    case 'title':
      return cmpString(a.title, b.title);
    case 'priority':
      return cmpNumber(PRIORITY_RANK[a.priority ?? 'NONE'], PRIORITY_RANK[b.priority ?? 'NONE']);
    case 'overallStatus':
      return cmpNumber(STATUS_RANK[a.overallStatus ?? 'TODO'], STATUS_RANK[b.overallStatus ?? 'TODO']);
    case 'dueDate':
      return cmpDate(a.dueDate, b.dueDate);
    case 'estimatedTotalMinutes':
      return cmpNumber(a.estimatedTotalMinutes, b.estimatedTotalMinutes);
    case 'createdAt': {
      const aCreated = (a as Task & { createdAt?: string | null }).createdAt;
      const bCreated = (b as Task & { createdAt?: string | null }).createdAt;
      return cmpDate(aCreated, bCreated);
    }
    default:
      return 0;
  }
}

export function sortTasksBy<T extends Task>(tasks: T[], field: string, order: SortOrder): T[] {
  if (!field || field === 'position') return tasks;
  const dir = order === 'DESC' ? -1 : 1;
  return [...tasks].sort((a, b) => compareTasks(a, b, field) * dir);
}

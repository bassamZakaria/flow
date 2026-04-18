export function formatDuration(minutes: number | null | undefined): string {
  if (!minutes) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatTaskNumber(projectKey: string, taskNumber: number): string {
  return `${projectKey}-${taskNumber}`;
}

export function priorityColor(priority: string): string {
  switch (priority) {
    case 'URGENT':
      return 'bg-red-100 text-red-700';
    case 'HIGH':
      return 'bg-orange-100 text-orange-700';
    case 'MEDIUM':
      return 'bg-yellow-100 text-yellow-700';
    case 'LOW':
      return 'bg-blue-100 text-blue-700';
    default:
      return 'bg-slate-100 text-slate-600';
  }
}

export function statusColor(status: string): string {
  switch (status) {
    case 'TODO':
      return 'bg-slate-100 text-slate-700';
    case 'ACTIVE':
      return 'bg-blue-100 text-blue-700';
    case 'DONE':
      return 'bg-green-100 text-green-700';
    case 'CANCELLED':
      return 'bg-red-100 text-red-700';
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

export function humanizeStatus(status: string): string {
  return status
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function lifecycleStepColor(stepKey: string): string {
  if (stepKey.startsWith('PENDING_')) return 'bg-amber-100 text-amber-700';
  switch (stepKey) {
    case 'RESEARCH': return 'bg-violet-100 text-violet-700';
    case 'DESIGN': return 'bg-pink-100 text-pink-700';
    case 'DESIGN_REVIEW': return 'bg-purple-100 text-purple-700';
    case 'FIX_DESIGN_COMMENTS': return 'bg-orange-100 text-orange-700';
    case 'DEVELOPMENT': return 'bg-blue-100 text-blue-700';
    case 'PR_REVIEW': return 'bg-indigo-100 text-indigo-700';
    case 'FIX_REVIEW_COMMENTS': return 'bg-orange-100 text-orange-700';
    case 'DONE': return 'bg-green-100 text-green-700';
    default: return 'bg-slate-100 text-slate-700';
  }
}

export interface TaskWarning {
  key: string;
  label: string;
  color: string;
}

export function getTaskWarnings(task: {
  overallStatus: string;
  dueDate?: string | null;
  estimatedTotalMinutes?: number;
  assignee?: { uuid: string } | null;
  assignees?: { uuid: string }[];
}): TaskWarning[] {
  const warnings: TaskWarning[] = [];
  const isOpen = task.overallStatus === 'TODO' || task.overallStatus === 'ACTIVE';
  if (!isOpen) return warnings;

  if (task.dueDate && new Date(task.dueDate) < new Date()) {
    warnings.push({ key: 'overdue', label: 'Overdue', color: 'bg-red-100 text-red-700' });
  }
  if (!task.estimatedTotalMinutes) {
    warnings.push({ key: 'unestimated', label: 'No estimate', color: 'bg-amber-100 text-amber-700' });
  }
  const hasAssignee = task.assignee || (task.assignees && task.assignees.length > 0);
  if (!hasAssignee) {
    warnings.push({ key: 'unassigned', label: 'Unassigned', color: 'bg-slate-100 text-slate-600' });
  }
  return warnings;
}

export function displayStatus(task: { overallStatus: string; lifecycleStatus?: string | null }): {
  label: string;
  color: string;
} {
  if (task.lifecycleStatus) {
    return {
      label: humanizeStatus(task.lifecycleStatus),
      color: lifecycleStepColor(task.lifecycleStatus),
    };
  }
  return {
    label: humanizeStatus(task.overallStatus),
    color: statusColor(task.overallStatus),
  };
}

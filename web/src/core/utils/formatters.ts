export function formatDuration(minutes: number | null | undefined): string {
  if (!minutes) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Parse ClickUp-style duration strings into minutes.
 *
 * Accepts combinations of weeks/days/hours/minutes/seconds, in any order, with
 * or without spaces, case-insensitive. Examples:
 *   "5m"       → 5
 *   "5h"       → 300
 *   "5h5m5s"   → 305 (seconds rounded into minutes → 5h 5m 5s ≈ 305m)
 *   "1d 2h"    → 600 (1d = 8 work hours)
 *   "2w"       → 4800 (2w = 10 work days)
 *   "90"       → 90 (bare integer treated as minutes, matching ClickUp)
 * Returns null if the input is empty or unparseable.
 *
 * Unit conventions follow ClickUp: 1d = 8h, 1w = 5d.
 */
export function parseDurationToMinutes(input: string): number | null {
  const str = input.trim().toLowerCase();
  if (!str) return null;
  // Bare integer → treat as minutes.
  if (/^\d+$/.test(str)) return parseInt(str, 10);
  const compact = str.replace(/\s+/g, '');
  const re = /(\d+(?:\.\d+)?)(w|d|h|m|s)/g;
  const unitToSeconds: Record<string, number> = {
    s: 1,
    m: 60,
    h: 3600,
    d: 8 * 3600,
    w: 5 * 8 * 3600,
  };
  let totalSeconds = 0;
  let consumed = '';
  let match: RegExpExecArray | null;
  while ((match = re.exec(compact)) !== null) {
    const n = parseFloat(match[1]);
    totalSeconds += n * unitToSeconds[match[2]];
    consumed += match[0];
  }
  if (!consumed || consumed !== compact) return null;
  return Math.max(0, Math.round(totalSeconds / 60));
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatTaskNumber(projectKey: string, taskNumber: number): string {
  if (!projectKey) return `T-${taskNumber}`;
  return `${projectKey}-${taskNumber}`;
}

export function priorityColor(priority: string): string {
  switch (priority) {
    case 'URGENT':
      return 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300';
    case 'HIGH':
      return 'bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300';
    case 'MEDIUM':
      return 'bg-yellow-50 text-yellow-700 dark:bg-yellow-500/10 dark:text-yellow-300';
    case 'LOW':
      return 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300';
    default:
      return 'bg-slate-100 text-slate-600 dark:bg-slate-700/60 dark:text-slate-300';
  }
}

export function statusColor(status: string): string {
  switch (status) {
    case 'TODO':
      return 'bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-300';
    case 'ACTIVE':
      return 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300';
    case 'DONE':
      return 'bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300';
    case 'CANCELLED':
      return 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300';
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-300';
  }
}

const STATUS_ACRONYMS = new Set(['PR', 'CI', 'CD', 'QA', 'API', 'UI', 'UX', 'SDK', 'SSO']);

export function humanizeStatus(status: string): string {
  return status
    .toUpperCase()
    .split('_')
    .map((w) => (STATUS_ACRONYMS.has(w) ? w : w.charAt(0) + w.slice(1).toLowerCase()))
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

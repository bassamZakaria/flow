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

export function doneStatusColor(status: string): string {
  switch (status) {
    case 'PENDING_DEPLOYMENT':
      return 'bg-amber-100 text-amber-700';
    case 'PENDING_DEMO':
      return 'bg-purple-100 text-purple-700';
    case 'PENDING_DOCUMENTATION':
      return 'bg-indigo-100 text-indigo-700';
    case 'COMPLETED':
      return 'bg-green-100 text-green-700';
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

export function displayStatus(task: { overallStatus: string; doneStatus?: string | null }): {
  label: string;
  color: string;
} {
  if (task.overallStatus === 'DONE' && task.doneStatus) {
    return {
      label: humanizeStatus(task.doneStatus),
      color: doneStatusColor(task.doneStatus),
    };
  }
  return {
    label: humanizeStatus(task.overallStatus),
    color: statusColor(task.overallStatus),
  };
}

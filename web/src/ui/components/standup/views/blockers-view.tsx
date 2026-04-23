import { AlertTriangle, CalendarClock, CheckCircle2, ClipboardList, Clock } from 'lucide-react';
import { LucideIcon } from 'lucide-react';
import { StandupData, StandupMember } from '@/core/types/standup';
import { sortMembersAlpha } from '@/core/utils/standup';
import { formatDuration } from '@/core/utils/formatters';
import { Card } from '@/ui/primitives/card';
import { Avatar } from '@/ui/components/shared/avatar';
import { EmptyState } from '@/ui/components/shared/empty-state';

interface Props {
  report: StandupData;
}

interface Row {
  key: string;
  member: StandupMember;
  title: string;
  ref?: string;
  hint: string;
}

export function BlockersView({ report }: Props) {
  const members = sortMembersAlpha(report.members);

  const overdue: Row[] = [];
  const dueToday: Row[] = [];
  const missing: Row[] = [];
  const underLogged: Row[] = [];

  const now = new Date();

  for (const m of members) {
    for (const t of m.overdueTasks) {
      const days = Math.max(1, Math.round((now.getTime() - new Date(t.dueDate).getTime()) / (1000 * 60 * 60 * 24)));
      overdue.push({
        key: `${m.user.uuid}-${t.uuid}`,
        member: m,
        title: t.title,
        ref: `${t.projectKey}-${t.taskNumber}`,
        hint: `${days}d overdue`,
      });
    }
    for (const t of m.todayTasks) {
      dueToday.push({
        key: `${m.user.uuid}-${t.uuid}`,
        member: m,
        title: t.title,
        ref: `${t.projectKey}-${t.taskNumber}`,
        hint: 'Due today',
      });
    }
    for (const t of m.missingDataTasks.slice(0, 10)) {
      missing.push({
        key: `${m.user.uuid}-${t.uuid}`,
        member: m,
        title: t.title,
        hint: t.missing.join(', '),
      });
    }
    if (m.totalMinutes > 0 && m.totalMinutes < 300) {
      underLogged.push({
        key: `under-${m.user.uuid}`,
        member: m,
        title: `Only ${formatDuration(m.totalMinutes)} logged`,
        hint: 'Under 5h',
      });
    }
  }

  const totals = overdue.length + dueToday.length + missing.length + underLogged.length;
  if (totals === 0) {
    return (
      <EmptyState
        icon={CheckCircle2}
        title="All clear"
        description="No blockers, overdue tasks, or missing data detected."
      />
    );
  }

  return (
    <div className="space-y-4">
      <Group icon={AlertTriangle} title="Overdue" tone="danger" rows={overdue} />
      <Group icon={CalendarClock} title="Due today" tone="warn" rows={dueToday} />
      <Group icon={Clock} title="Under-logged" tone="warn" rows={underLogged} />
      <Group icon={ClipboardList} title="Missing data" tone="muted" rows={missing} />
    </div>
  );
}

function Group({
  icon: Icon,
  title,
  tone,
  rows,
}: {
  icon: LucideIcon;
  title: string;
  tone: 'danger' | 'warn' | 'muted';
  rows: Row[];
}) {
  if (rows.length === 0) return null;

  const headTone = {
    danger: 'text-red-600 dark:text-red-400',
    warn: 'text-amber-600 dark:text-amber-400',
    muted: 'text-slate-600 dark:text-slate-400',
  }[tone];

  const hintTone = {
    danger: 'text-red-500',
    warn: 'text-amber-500',
    muted: 'text-slate-500 dark:text-slate-400',
  }[tone];

  return (
    <Card className="overflow-hidden">
      <div className={`flex items-center gap-2 border-b border-slate-200 px-4 py-2 dark:border-slate-700 ${headTone}`}>
        <Icon size={14} />
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="text-xs font-normal opacity-80">({rows.length})</span>
      </div>
      <ul className="divide-y divide-slate-100 dark:divide-slate-700/50">
        {rows.map((r) => (
          <li key={r.key} className="flex min-w-0 items-center gap-3 px-4 py-2 text-sm">
            <Avatar name={`${r.member.user.firstName} ${r.member.user.lastName}`} size="sm" />
            <span className="shrink-0 truncate text-xs font-medium text-slate-600 dark:text-slate-300">
              {r.member.user.firstName}
            </span>
            {r.ref && (
              <span className="shrink-0 font-mono text-xs text-slate-500 dark:text-slate-400">
                {r.ref}
              </span>
            )}
            <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-200">{r.title}</span>
            <span className={`shrink-0 text-xs font-medium ${hintTone}`}>{r.hint}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

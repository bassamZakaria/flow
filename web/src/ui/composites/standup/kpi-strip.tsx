import clsx from 'clsx';
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, Users } from 'lucide-react';
import { LucideIcon } from 'lucide-react';
import { StandupData, StandupHistoryBatchItem } from '@/core/types/standup';
import { formatDuration } from '@/core/utils/formatters';

interface Props {
  report: StandupData;
  previous?: StandupHistoryBatchItem;
}

export function StandupKpiStrip({ report, previous }: Props) {
  const tiles: TileProps[] = [
    {
      label: 'Reporting',
      value: `${report.totalMembers}`,
      sub: 'people',
      icon: Users,
      delta: previous ? report.totalMembers - previous.totalMembers : null,
      deltaGoodIsPositive: true,
    },
    {
      label: 'Logged',
      value: formatDuration(report.totalMinutes),
      icon: Clock,
      delta: previous ? report.totalMinutes - previous.totalMinutesLogged : null,
      deltaRender: (d) => (d === 0 ? null : `${d > 0 ? '+' : ''}${formatDuration(Math.abs(d))}`),
      deltaGoodIsPositive: true,
    },
    {
      label: 'Completed',
      value: `${report.totalTasksCompleted}`,
      sub: 'tasks',
      icon: CheckCircle2,
      delta: previous ? report.totalTasksCompleted - previous.totalTasksCompleted : null,
      deltaGoodIsPositive: true,
    },
    {
      label: 'Overdue',
      value: `${report.totalOverdue}`,
      icon: AlertTriangle,
      tone: report.totalOverdue > 0 ? 'danger' : 'ok',
      delta: previous ? report.totalOverdue - previous.totalOverdue : null,
      deltaGoodIsPositive: false,
    },
    {
      label: 'At risk today',
      value: `${report.members.reduce((s, m) => s + m.todayTasks.length, 0)}`,
      sub: 'due today',
      icon: CalendarClock,
      tone: report.members.some((m) => m.todayTasks.length > 0) ? 'warn' : 'ok',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {tiles.map((t) => (
        <KpiTile key={t.label} {...t} />
      ))}
    </div>
  );
}

type Tone = 'default' | 'warn' | 'danger' | 'ok';

interface TileProps {
  label: string;
  value: string;
  sub?: string;
  icon: LucideIcon;
  tone?: Tone;
  delta?: number | null;
  deltaGoodIsPositive?: boolean;
  deltaRender?: (d: number) => string | null;
}

function KpiTile({ label, value, sub, icon: Icon, tone = 'default', delta, deltaGoodIsPositive = true, deltaRender }: TileProps) {
  const toneClasses: Record<Tone, string> = {
    default: 'text-slate-500 dark:text-slate-400',
    warn: 'text-amber-600 dark:text-amber-400',
    danger: 'text-red-600 dark:text-red-400',
    ok: 'text-emerald-600 dark:text-emerald-400',
  };

  const deltaLabel = (() => {
    if (delta === null || delta === undefined) return null;
    if (deltaRender) return deltaRender(delta);
    if (delta === 0) return null;
    return `${delta > 0 ? '+' : ''}${delta}`;
  })();

  const deltaTone = (() => {
    if (delta === null || delta === undefined || delta === 0) return 'text-slate-400 dark:text-slate-500';
    const isGood = deltaGoodIsPositive ? delta > 0 : delta < 0;
    return isGood ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400';
  })();

  return (
    <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-sm md:py-2.5 dark:border-slate-700 dark:bg-slate-800">
      <div className={clsx('mt-0.5 shrink-0', toneClasses[tone])}>
        <Icon size={15} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</div>
        <div className="flex items-baseline gap-1.5">
          <span className="truncate text-lg font-semibold text-slate-900 dark:text-white">{value}</span>
          {sub && <span className="truncate text-xs text-slate-500 dark:text-slate-400">{sub}</span>}
        </div>
        {deltaLabel && <div className={clsx('mt-0.5 text-[11px] font-medium', deltaTone)}>{deltaLabel} vs prev</div>}
      </div>
    </div>
  );
}

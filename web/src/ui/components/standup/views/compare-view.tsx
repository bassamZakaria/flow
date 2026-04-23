import { useMemo } from 'react';
import { LineChart } from 'lucide-react';
import { StandupData, StandupHistoryBatchItem } from '@/core/types/standup';
import { formatDuration } from '@/core/utils/formatters';
import { Card } from '@/ui/primitives/card';
import { Avatar } from '@/ui/components/shared/avatar';
import { EmptyState } from '@/ui/components/shared/empty-state';

interface Props {
  report: StandupData;
  history: StandupHistoryBatchItem[];
}

interface MemberSeries {
  userUuid: string;
  firstName: string;
  lastName: string;
  minutes: number[];
  overdue: number[];
  completed: number[];
  totalMinutes: number;
  totalOverdue: number;
  totalCompleted: number;
}

export function CompareView({ report, history }: Props) {
  const series = useMemo(() => buildSeries(report, history), [report, history]);
  const dates = useMemo(() => buildDates(report, history), [report, history]);

  if (series.length === 0) {
    return (
      <EmptyState
        icon={LineChart}
        title="Not enough history"
        description="Compare needs at least one saved report to show trends."
      />
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2 dark:border-slate-700">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          Last {dates.length} working days — per member
        </h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {dates[0]} → {dates[dates.length - 1]}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
            <tr>
              <th className="px-4 py-2 text-left font-semibold">Member</th>
              <th className="px-4 py-2 text-left font-semibold">Hours logged</th>
              <th className="px-4 py-2 text-left font-semibold">Overdue</th>
              <th className="px-4 py-2 text-left font-semibold">Completed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
            {series.map((s) => (
              <tr key={s.userUuid}>
                <td className="px-4 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Avatar name={`${s.firstName} ${s.lastName}`} size="sm" />
                    <span className="truncate text-slate-800 dark:text-slate-200">
                      {s.firstName} {s.lastName}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-2">
                  <SparkCell values={s.minutes} label={formatDuration(s.totalMinutes)} color="stroke-sky-500" fill="fill-sky-500/20" />
                </td>
                <td className="px-4 py-2">
                  <SparkCell values={s.overdue} label={`${s.totalOverdue}`} color="stroke-red-500" fill="fill-red-500/15" />
                </td>
                <td className="px-4 py-2">
                  <SparkCell values={s.completed} label={`${s.totalCompleted}`} color="stroke-emerald-500" fill="fill-emerald-500/15" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function buildSeries(report: StandupData, history: StandupHistoryBatchItem[]): MemberSeries[] {
  // Oldest → newest across history (which is sorted DESC by date), plus current report last.
  const ordered = [...history].sort((a, b) => a.reportDate.localeCompare(b.reportDate));

  const byUser = new Map<string, MemberSeries>();

  for (const h of ordered) {
    for (const pm of h.perMember) {
      let s = byUser.get(pm.userUuid);
      if (!s) {
        s = {
          userUuid: pm.userUuid,
          firstName: pm.firstName,
          lastName: pm.lastName,
          minutes: [],
          overdue: [],
          completed: [],
          totalMinutes: 0,
          totalOverdue: 0,
          totalCompleted: 0,
        };
        byUser.set(pm.userUuid, s);
      }
      s.minutes.push(pm.totalMinutes);
      s.overdue.push(pm.overdueCount);
      s.completed.push(pm.completedCount);
      s.totalMinutes += pm.totalMinutes;
      s.totalOverdue += pm.overdueCount;
      s.totalCompleted += pm.completedCount;
    }
  }

  for (const m of report.members) {
    let s = byUser.get(m.user.uuid);
    if (!s) {
      s = {
        userUuid: m.user.uuid,
        firstName: m.user.firstName,
        lastName: m.user.lastName,
        minutes: [],
        overdue: [],
        completed: [],
        totalMinutes: 0,
        totalOverdue: 0,
        totalCompleted: 0,
      };
      byUser.set(m.user.uuid, s);
    }
    s.minutes.push(m.totalMinutes);
    s.overdue.push(m.overdueTasks.length);
    s.completed.push(m.entries.length);
    s.totalMinutes += m.totalMinutes;
    s.totalOverdue += m.overdueTasks.length;
    s.totalCompleted += m.entries.length;
  }

  return Array.from(byUser.values()).sort((a, b) => {
    const first = a.firstName.localeCompare(b.firstName, undefined, { sensitivity: 'base' });
    if (first !== 0) return first;
    return a.lastName.localeCompare(b.lastName, undefined, { sensitivity: 'base' });
  });
}

function buildDates(report: StandupData, history: StandupHistoryBatchItem[]): string[] {
  const dates = history.map((h) => h.reportDate).sort();
  if (!dates.includes(report.reportDate)) dates.push(report.reportDate);
  return dates;
}

function SparkCell({
  values,
  label,
  color,
  fill,
}: {
  values: number[];
  label: string;
  color: string;
  fill: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <Sparkline values={values} color={color} fill={fill} />
      <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}</span>
    </div>
  );
}

function Sparkline({ values, color, fill }: { values: number[]; color: string; fill: string }) {
  const w = 96;
  const h = 24;
  if (values.length === 0) {
    return <svg width={w} height={h} aria-hidden />;
  }
  const max = Math.max(...values, 1);
  const step = values.length > 1 ? w / (values.length - 1) : 0;
  const points = values.map((v, i) => [i * step, h - (v / max) * (h - 2) - 1]);

  const path = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${path} L${w},${h} L0,${h} Z`;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      <path d={area} className={fill} />
      <path d={path} className={`${color} fill-none`} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

import { useMemo } from 'react';
import { Avatar } from '@/ui/components/shared/avatar';
import { VacationRequest } from '@/core/types/domain';
import { vacationTypeColor } from './vacation-type-badge';

interface Props {
  month: Date;
  vacations: VacationRequest[];
}

/** Month grid showing approved vacations as colored bars spanning days. */
export function TeamCalendar({ month, vacations }: Props) {
  const { days, weeks } = useMemo(() => buildMonthGrid(month), [month]);

  // Group vacations by requester so each person occupies a row
  const rowsByUser = useMemo(() => {
    const map = new Map<number, { name: string; avatar?: string | null; entries: VacationRequest[] }>();
    for (const v of vacations) {
      const id = v.requesterId;
      if (!map.has(id)) {
        map.set(id, {
          name: v.requester ? `${v.requester.firstName} ${v.requester.lastName}` : `User #${id}`,
          avatar: v.requester?.avatarUrl,
          entries: [],
        });
      }
      map.get(id)!.entries.push(v);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [vacations]);

  if (rowsByUser.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400">
        No approved time off in this month.
      </div>
    );
  }

  const monthStart = days[0];
  const monthEnd = days[days.length - 1];

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
      <div className="min-w-[960px]">
        {/* Weekday header */}
        <div className="grid grid-cols-[200px_repeat(7,minmax(0,1fr))] border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          <div className="p-2">Member</div>
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="p-2 text-center">{d}</div>
          ))}
        </div>

        {/* Weeks */}
        {weeks.map((weekDays, wIdx) => (
          <div key={wIdx} className="border-b border-slate-100 dark:border-slate-700">
            {/* Day numbers row */}
            <div className="grid grid-cols-[200px_repeat(7,minmax(0,1fr))] bg-slate-50/40 dark:bg-slate-900/30">
              <div className="p-1 text-[10px] text-slate-400" />
              {weekDays.map((d) => (
                <div
                  key={d.iso}
                  className={`p-1 text-[10px] ${
                    d.inMonth ? 'text-slate-500 dark:text-slate-400' : 'text-slate-300 dark:text-slate-600'
                  }`}
                >
                  {d.day}
                </div>
              ))}
            </div>

            {/* Member rows */}
            {rowsByUser.map((row) => (
              <div key={row.name + wIdx} className="grid grid-cols-[200px_repeat(7,minmax(0,1fr))] items-center border-t border-slate-100 dark:border-slate-700">
                <div className="flex items-center gap-2 p-2 min-w-0">
                  <Avatar name={row.name} src={row.avatar} size="sm" />
                  <span className="truncate text-xs text-slate-700 dark:text-slate-200">{row.name}</span>
                </div>
                <div className="col-span-7 relative h-8">
                  {/* Day grid cells */}
                  <div className="absolute inset-0 grid grid-cols-7">
                    {weekDays.map((d) => (
                      <div key={d.iso} className={`border-l border-slate-100 dark:border-slate-700 ${!d.inMonth ? 'bg-slate-50 dark:bg-slate-900/30' : ''}`} />
                    ))}
                  </div>
                  {/* Bars */}
                  {row.entries.map((v) => {
                    const bar = computeBar(v, weekDays, monthStart, monthEnd);
                    if (!bar) return null;
                    return (
                      <div
                        key={v.uuid}
                        title={`${v.type} • ${v.startDate} → ${v.endDate}${v.reason ? ` • ${v.reason}` : ''}`}
                        className="absolute top-1.5 h-5 truncate rounded px-2 text-[10px] font-medium text-white shadow-sm"
                        style={{
                          left: `${bar.leftPct}%`,
                          width: `${bar.widthPct}%`,
                          background: vacationTypeColor(v.type),
                        }}
                      >
                        {labelFor(v.type)}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function labelFor(type: string): string {
  switch (type) {
    case 'VACATION':
      return 'Vacation';
    case 'SICK':
      return 'Sick';
    case 'PERSONAL':
      return 'Personal';
    case 'UNPAID':
      return 'Unpaid';
    default:
      return type;
  }
}

interface GridDay {
  date: Date;
  iso: string;
  day: number;
  inMonth: boolean;
}

function buildMonthGrid(month: Date): { days: GridDay[]; weeks: GridDay[][] } {
  const y = month.getFullYear();
  const m = month.getMonth();
  const first = new Date(y, m, 1);
  const gridStart = new Date(first);
  gridStart.setDate(first.getDate() - first.getDay()); // Sunday start
  const days: GridDay[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    days.push({ date: d, iso: toIso(d), day: d.getDate(), inMonth: d.getMonth() === m });
  }
  const weeks: GridDay[][] = [];
  for (let i = 0; i < 6; i++) weeks.push(days.slice(i * 7, i * 7 + 7));
  return { days, weeks };
}

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeBar(
  v: VacationRequest,
  weekDays: GridDay[],
  _gridStart: GridDay,
  _gridEnd: GridDay,
): { leftPct: number; widthPct: number } | null {
  const weekStart = weekDays[0].iso;
  const weekEnd = weekDays[6].iso;
  if (v.endDate < weekStart || v.startDate > weekEnd) return null;
  const start = v.startDate > weekStart ? v.startDate : weekStart;
  const end = v.endDate < weekEnd ? v.endDate : weekEnd;
  const startIdx = weekDays.findIndex((d) => d.iso === start);
  const endIdx = weekDays.findIndex((d) => d.iso === end);
  if (startIdx < 0 || endIdx < 0) return null;
  const leftPct = (startIdx / 7) * 100;
  const widthPct = ((endIdx - startIdx + 1) / 7) * 100;
  return { leftPct, widthPct };
}

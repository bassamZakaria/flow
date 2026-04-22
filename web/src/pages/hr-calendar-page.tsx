import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Card } from '@/ui/primitives/card';
import { Button } from '@/ui/primitives/button';
import { Select } from '@/ui/primitives/input';
import { Skeleton } from '@/ui/components/shared/skeleton';
import { TeamCalendar } from '@/ui/components/hr/team-calendar';
import { useVacationCalendar } from '@/core/hooks/use-hr';
import { VacationType } from '@/core/types/domain';

export function HrCalendarPage() {
  const [cursor, setCursor] = useState(() => firstOfMonth(new Date()));
  const [typeFilter, setTypeFilter] = useState<VacationType | ''>('');

  const range = useMemo(() => {
    const from = new Date(cursor);
    from.setDate(1);
    from.setDate(from.getDate() - from.getDay());
    const to = new Date(from);
    to.setDate(to.getDate() + 42);
    return {
      from: toIso(from),
      to: toIso(to),
      type: typeFilter || undefined,
    };
  }, [cursor, typeFilter]);

  const { data, isLoading } = useVacationCalendar(range);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-500/10 text-brand-400">
            <CalendarDays size={20} />
          </div>
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Team Calendar</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">Approved time off across the team.</p>
          </div>
        </div>
      </div>

      <Card className="flex flex-wrap items-center gap-3 p-3">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setCursor(addMonths(cursor, -1))}
          aria-label="Previous month"
          className="whitespace-nowrap shrink-0"
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </Button>
        <div className="min-w-[180px] text-center text-base font-semibold text-slate-900 dark:text-white">
          {cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setCursor(addMonths(cursor, 1))}
          aria-label="Next month"
          className="whitespace-nowrap shrink-0"
        >
          <ChevronRight size={16} aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setCursor(firstOfMonth(new Date()))}
          className="whitespace-nowrap shrink-0"
        >
          Today
        </Button>

        <div className="ml-auto flex min-w-0 items-end gap-2">
          <div className="min-w-0">
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Type</label>
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as VacationType | '')}
              className="min-w-0 sm:w-40"
              aria-label="Filter by type"
            >
              <option value="">All types</option>
              <option value={VacationType.Vacation}>Vacation</option>
              <option value={VacationType.Sick}>Sick</option>
              <option value={VacationType.Personal}>Personal</option>
              <option value={VacationType.Unpaid}>Unpaid</option>
            </Select>
          </div>
        </div>
      </Card>

      {isLoading && <Skeleton className="h-96 rounded-lg" />}
      {!isLoading && data && <TeamCalendar month={cursor} vacations={data} />}
    </div>
  );
}

function firstOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
}
function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

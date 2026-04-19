import { Link } from 'react-router-dom';
import { CalendarDays, Plane } from 'lucide-react';
import { Card } from '@/ui/primitives/card';
import { Skeleton } from '@/ui/components/shared/skeleton';
import { Avatar } from '@/ui/components/shared/avatar';
import { VacationTypeBadge } from '@/ui/components/hr/vacation-type-badge';
import { VacationStatusBadge } from '@/ui/components/hr/vacation-status-badge';
import { useMyUpcomingVacations, useOutToday } from '@/core/hooks/use-hr';
import { VacationRequest } from '@/core/types/domain';

export function MyUpcomingTimeOff({ userUuid }: { userUuid: string | undefined }) {
  const { data, isLoading } = useMyUpcomingVacations(userUuid);

  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Plane size={16} className="text-brand-400" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Your upcoming time off</h3>
        </div>
        <Link to="/hr/requests" className="text-xs text-brand-400 hover:underline">Manage</Link>
      </div>
      {isLoading && <Skeleton className="h-12 rounded" />}
      {!isLoading && (!data || data.length === 0) && (
        <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
          No upcoming time off.{' '}
          <Link to="/hr/requests" className="text-brand-400 hover:underline">Request some</Link>.
        </div>
      )}
      {!isLoading && data && data.length > 0 && (
        <ul className="space-y-2">
          {data.slice(0, 5).map((v) => (
            <li key={v.uuid} className="flex flex-wrap items-center gap-2">
              <VacationTypeBadge type={v.type} />
              <VacationStatusBadge status={v.status} />
              <span className="text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
                {formatRange(v)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function TeamOutToday() {
  const { data, isLoading } = useOutToday();

  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarDays size={16} className="text-brand-400" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Team out today</h3>
        </div>
        <Link to="/hr/calendar" className="text-xs text-brand-400 hover:underline">Calendar</Link>
      </div>
      {isLoading && <Skeleton className="h-12 rounded" />}
      {!isLoading && (!data || data.length === 0) && (
        <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">Everyone's in today.</div>
      )}
      {!isLoading && data && data.length > 0 && (
        <ul className="space-y-2">
          {data.slice(0, 6).map((v) => (
            <li key={v.uuid} className="flex flex-wrap items-center gap-2">
              {v.requester && (
                <div className="flex min-w-0 items-center gap-2">
                  <Avatar
                    name={`${v.requester.firstName} ${v.requester.lastName}`}
                    src={v.requester.avatarUrl}
                    size="sm"
                  />
                  <span className="truncate text-xs text-slate-700 dark:text-slate-300">
                    {v.requester.firstName} {v.requester.lastName}
                  </span>
                </div>
              )}
              <VacationTypeBadge type={v.type} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function formatRange(v: VacationRequest): string {
  const start = new Date(`${v.startDate}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  if (v.startDate === v.endDate) return start;
  const end = new Date(`${v.endDate}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `${start} – ${end}`;
}

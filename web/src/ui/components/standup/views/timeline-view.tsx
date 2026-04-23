import { StandupData } from '@/core/types/standup';
import { sortMembersAlpha } from '@/core/utils/standup';
import { formatDuration } from '@/core/utils/formatters';
import { Avatar } from '@/ui/components/shared/avatar';
import { EmptyState } from '@/ui/components/shared/empty-state';
import { Card } from '@/ui/primitives/card';
import { Activity } from 'lucide-react';

interface Props {
  report: StandupData;
}

// Timeline spans 9am → 7pm (10 hours). We use a proportional bar per member
// where each time entry is sized by its duration and placed in-order without
// real timestamps — the backend exposes durations, not start/end. This is an
// honest "stacked duration" strip, not a real-time Gantt.
const TOTAL_WINDOW_MINUTES = 10 * 60;

const PALETTE = [
  'bg-sky-500',
  'bg-violet-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-indigo-500',
  'bg-teal-500',
  'bg-orange-500',
];

function projectColor(key: string): string {
  if (!key) return 'bg-slate-400';
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

export function TimelineView({ report }: Props) {
  const members = sortMembersAlpha(report.members);

  if (members.length === 0) {
    return <EmptyState icon={Activity} title="No activity to plot" />;
  }

  const hours = Array.from({ length: 11 }, (_, i) => 9 + i);

  return (
    <Card className="overflow-hidden">
      <div className="grid grid-cols-[160px_minmax(0,1fr)] items-stretch text-xs">
        <div className="border-r border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
          Member
        </div>
        <div className="relative bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
          <div className="flex text-[10px] font-medium text-slate-400">
            {hours.map((h) => (
              <div key={h} className="flex-1 text-left">
                {h % 12 === 0 ? 12 : h % 12}{h < 12 ? 'a' : 'p'}
              </div>
            ))}
          </div>
        </div>

        {members.map((m) => (
          <MemberRow key={m.user.uuid} member={m} />
        ))}
      </div>
    </Card>
  );
}

function MemberRow({ member }: { member: StandupData['members'][number] }) {
  return (
    <>
      <div className="flex min-w-0 items-center gap-2 border-t border-slate-200 px-3 py-2 dark:border-slate-700">
        <Avatar name={`${member.user.firstName} ${member.user.lastName}`} size="sm" />
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
            {member.user.firstName} {member.user.lastName}
          </div>
          <div className="text-[11px] text-slate-500">{formatDuration(member.totalMinutes)}</div>
        </div>
      </div>
      <div className="relative border-t border-slate-200 px-3 py-2 dark:border-slate-700">
        {member.entries.length === 0 ? (
          <div className="flex h-6 items-center text-[11px] text-slate-400 dark:text-slate-500">
            No time entries logged
          </div>
        ) : (
          <div className="relative flex h-6 w-full gap-px overflow-hidden rounded bg-slate-100 dark:bg-slate-700/40">
            {member.entries.map((e, i) => {
              const width = Math.max(
                1,
                (e.durationMinutes / TOTAL_WINDOW_MINUTES) * 100,
              );
              return (
                <div
                  key={i}
                  className={`${projectColor(e.projectKey)} flex h-full items-center justify-start overflow-hidden whitespace-nowrap px-1 text-[10px] font-medium text-white/90`}
                  style={{ width: `${width}%` }}
                  title={`${e.projectKey}-${e.taskNumber} ${e.taskTitle} — ${formatDuration(e.durationMinutes)}`}
                >
                  <span className="truncate">{e.projectKey}-{e.taskNumber}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

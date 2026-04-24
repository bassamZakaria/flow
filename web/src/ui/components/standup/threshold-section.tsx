import { AlertCircle, CheckCircle2, Clock, Trophy } from 'lucide-react';
import { StandupMemberSummary, StandupThresholdBuckets } from '@/core/types/standup';
import { formatDuration } from '@/core/utils/formatters';

interface Props {
  buckets: StandupThresholdBuckets;
  topHours: StandupMemberSummary[];
}

export function StandupThresholdSection({ buckets, topHours }: Props) {
  const thresholdLabel = formatDuration(buckets.thresholdMinutes);

  return (
    <section className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
      <Bucket
        title="Under threshold"
        subtitle={`less than ${thresholdLabel}`}
        icon={AlertCircle}
        tone="red"
        members={buckets.underThreshold}
        emptyLabel="Nobody below threshold — clean day."
      />
      <Bucket
        title="Zero logs"
        subtitle="no time entries"
        icon={Clock}
        tone="yellow"
        members={buckets.zeroLogs}
        emptyLabel="Everyone logged time."
      />
      <Bucket
        title="Met / exceeded"
        subtitle={`${thresholdLabel}+`}
        icon={CheckCircle2}
        tone="green"
        members={buckets.met}
        emptyLabel="Nobody hit the threshold yet."
      />
      <Bucket
        title="Top hours"
        subtitle="top 3 contributors"
        icon={Trophy}
        tone="blue"
        members={topHours}
        emptyLabel="No logs yet."
      />
    </section>
  );
}

type Tone = 'red' | 'yellow' | 'green' | 'blue';

const toneClasses: Record<Tone, { border: string; icon: string; chip: string }> = {
  red: {
    border: 'border-red-200 dark:border-red-500/30',
    icon: 'text-red-500',
    chip: 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  },
  yellow: {
    border: 'border-amber-200 dark:border-amber-500/30',
    icon: 'text-amber-500',
    chip: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  },
  green: {
    border: 'border-emerald-200 dark:border-emerald-500/30',
    icon: 'text-emerald-500',
    chip: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  },
  blue: {
    border: 'border-blue-200 dark:border-blue-500/30',
    icon: 'text-blue-500',
    chip: 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  },
};

interface BucketProps {
  title: string;
  subtitle: string;
  icon: typeof AlertCircle;
  tone: Tone;
  members: StandupMemberSummary[];
  emptyLabel: string;
}

function Bucket({ title, subtitle, icon: Icon, tone, members, emptyLabel }: BucketProps) {
  const c = toneClasses[tone];
  return (
    <div className={`rounded-md border bg-white dark:bg-gray-900 ${c.border}`}>
      <header className="flex items-center gap-2 border-b border-gray-100 px-3 py-2 dark:border-gray-800">
        <Icon size={14} className={`shrink-0 ${c.icon}`} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">{title}</div>
          <div className="truncate text-[11px] text-gray-500">{subtitle}</div>
        </div>
        <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${c.chip}`}>
          {members.length}
        </span>
      </header>
      <ul className="max-h-48 space-y-1 overflow-auto px-3 py-2 text-xs">
        {members.length === 0 ? (
          <li className="text-gray-400">{emptyLabel}</li>
        ) : (
          members.map((m) => (
            <li key={m.userUuid} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-gray-800 dark:text-gray-200">
                {m.firstName} {m.lastName}
                {m.isLead && <span className="ml-1 text-[10px] text-gray-500">(lead)</span>}
                {m.squadName && (
                  <span className="ml-1 text-[10px] text-gray-500">· {m.squadName}</span>
                )}
              </span>
              <span className="shrink-0 font-mono text-[11px] text-gray-600 dark:text-gray-400">
                {formatDuration(m.totalMinutes)}
              </span>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

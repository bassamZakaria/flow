import { AlertTriangle, CalendarClock, Clock, ClipboardList, Sparkles } from 'lucide-react';
import { Icon } from '@/ui/atoms';
import { Card, Avatar } from '@/ui/primitives';
import { StandupMember } from '@/core/types/standup';
import { formatDuration } from '@/core/utils/formatters';

interface Props {
  member: StandupMember;
  dayName: string;
  expanded?: boolean;
}

const DAILY_TARGET = 480; // 8h in minutes

export function StandupMemberCard({ member: m, dayName, expanded = false }: Props) {
  const progress = Math.min(1, m.totalMinutes / DAILY_TARGET);
  const { yesterday, today, blockers } = m.suggestions;
  const hasSummary = yesterday || today || blockers;

  return (
    <Card className="flex flex-col gap-3 p-4">
      <header className="flex items-center gap-3">
        <Avatar name={`${m.user.firstName} ${m.user.lastName}`} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-semibold text-slate-900 dark:text-white">
              {m.user.firstName} {m.user.lastName}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Icon name="Clock" size={11} className="shrink-0" />
            <span className="truncate">{formatDuration(m.totalMinutes)} · {dayName}</span>
          </div>
        </div>
        <TimeRing progress={progress} minutes={m.totalMinutes} />
      </header>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <SummaryColumn icon={Sparkles} title="Yesterday" empty="—" text={yesterday} expanded={expanded} />
        <SummaryColumn icon={Sparkles} title="Today" empty="—" text={today} expanded={expanded} />
        <SummaryColumn icon={AlertTriangle} title="Blockers" tone="danger" empty="None" text={blockers} expanded={expanded} />
      </div>

      {!hasSummary && (
        <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
          No summary yet — regenerate the report to populate.
        </div>
      )}

      <footer className="flex flex-wrap items-center gap-1.5">
        <StatChip
          icon={AlertTriangle}
          label={`${m.overdueTasks.length} overdue`}
          tone={m.overdueTasks.length > 0 ? 'danger' : 'muted'}
        />
        <StatChip
          icon={CalendarClock}
          label={`${m.todayTasks.length} due today`}
          tone={m.todayTasks.length > 0 ? 'warn' : 'muted'}
        />
        <StatChip
          icon={ClipboardList}
          label={`${m.missingDataTasks.length} missing data`}
          tone={m.missingDataTasks.length > 0 ? 'warn' : 'muted'}
        />
        <StatChip
          icon={Clock}
          label={`${m.entries.length} time entries`}
          tone="muted"
        />
      </footer>

      {expanded && (
        <div className="space-y-3 border-t border-slate-200 pt-3 dark:border-slate-700">
          {m.entries.length > 0 && <EntriesList entries={m.entries} />}
          {m.overdueTasks.length > 0 && <TaskSection title="Overdue" tone="danger" tasks={m.overdueTasks.map((t) => ({ ...t, hint: `Due ${new Date(t.dueDate).toLocaleDateString()}` }))} />}
          {m.todayTasks.length > 0 && <TaskSection title="Due today" tone="warn" tasks={m.todayTasks} />}
          {m.missingDataTasks.length > 0 && (
            <div>
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                Missing data ({m.missingDataTasks.length})
              </h4>
              <ul className="space-y-0.5 text-sm">
                {m.missingDataTasks.slice(0, 10).map((t) => (
                  <li key={t.uuid} className="truncate text-slate-600 dark:text-slate-400">
                    {t.title} <span className="text-xs text-amber-500">— {t.missing.join(', ')}</span>
                  </li>
                ))}
                {m.missingDataTasks.length > 10 && (
                  <li className="text-xs text-slate-400">…and {m.missingDataTasks.length - 10} more</li>
                )}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function TimeRing({ progress, minutes }: { progress: number; minutes: number }) {
  const r = 18;
  const circumference = 2 * Math.PI * r;
  const dash = circumference * progress;
  const colour = minutes === 0
    ? 'stroke-slate-300 dark:stroke-slate-600'
    : minutes < 300
      ? 'stroke-amber-500'
      : 'stroke-emerald-500';

  return (
    <div className="relative shrink-0" aria-label={`${formatDuration(minutes)} logged`}>
      <svg width="44" height="44" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r={r} className="fill-none stroke-slate-200 dark:stroke-slate-700" strokeWidth="3" />
        <circle
          cx="22"
          cy="22"
          r={r}
          strokeWidth="3"
          strokeLinecap="round"
          className={`fill-none ${colour}`}
          strokeDasharray={`${dash} ${circumference}`}
          transform="rotate(-90 22 22)"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-slate-700 dark:text-slate-200">
        {Math.round(progress * 100)}%
      </span>
    </div>
  );
}

function SummaryColumn({
  icon: Icon,
  title,
  text,
  empty,
  tone = 'default',
  expanded,
}: {
  icon: typeof Sparkles;
  title: string;
  text: string;
  empty: string;
  tone?: 'default' | 'danger';
  expanded: boolean;
}) {
  const toneClass = tone === 'danger'
    ? 'text-red-600 dark:text-red-400'
    : 'text-slate-600 dark:text-slate-300';

  return (
    <div className="min-w-0 rounded-md border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-700/60 dark:bg-slate-800/40">
      <div className={`mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide ${toneClass}`}>
        <Icon size={11} /> {title}
      </div>
      {text ? (
        <div className={`whitespace-pre-line text-xs text-slate-700 dark:text-slate-300 ${expanded ? '' : 'line-clamp-4'}`}>
          {text}
        </div>
      ) : (
        <div className="text-xs text-slate-400 dark:text-slate-500">{empty}</div>
      )}
    </div>
  );
}

function StatChip({ icon: Icon, label, tone }: { icon: typeof Clock; label: string; tone: 'muted' | 'warn' | 'danger' }) {
  const tones = {
    muted: 'bg-slate-100 text-slate-600 dark:bg-slate-700/60 dark:text-slate-300',
    warn: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    danger: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  };
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}>
      <Icon size={10} /> {label}
    </span>
  );
}

function EntriesList({ entries }: { entries: StandupMember['entries'] }) {
  return (
    <div>
      <h4 className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
        <Icon name="Clock" size={11} /> Time entries ({entries.length})
      </h4>
      <ul className="space-y-0.5 text-sm">
        {entries.map((e, i) => (
          <li key={i} className="flex min-w-0 items-center gap-2 text-slate-700 dark:text-slate-300">
            <span className="shrink-0 text-xs text-slate-400">{i + 1}.</span>
            <span className="shrink-0 font-mono text-xs text-slate-500">
              {e.projectKey}-{e.taskNumber}
            </span>
            <span className="truncate">{e.taskTitle}</span>
            <span className="ml-auto shrink-0 text-xs text-slate-500">{formatDuration(e.durationMinutes)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TaskSection({
  title,
  tone,
  tasks,
}: {
  title: string;
  tone: 'danger' | 'warn';
  tasks: Array<{ uuid: string; title: string; taskNumber: number; projectKey: string; hint?: string }>;
}) {
  const toneClass = tone === 'danger'
    ? 'text-red-600 dark:text-red-400'
    : 'text-amber-600 dark:text-amber-400';

  return (
    <div>
      <h4 className={`mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide ${toneClass}`}>
        <Icon name="AlertTriangle" size={11} /> {title} ({tasks.length})
      </h4>
      <ul className="space-y-0.5 text-sm">
        {tasks.map((t) => (
          <li key={t.uuid} className="flex min-w-0 items-center gap-2 text-slate-700 dark:text-slate-300">
            <span className="shrink-0 font-mono text-xs text-slate-500">
              {t.projectKey}-{t.taskNumber}
            </span>
            <span className="truncate">{t.title}</span>
            {t.hint && <span className="ml-auto shrink-0 text-xs text-slate-400">{t.hint}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

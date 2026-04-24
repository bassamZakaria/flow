import { AlertTriangle, Clock, Copy, GitMerge, Target } from 'lucide-react';
import { StandupConsolidatedAsk } from '@/core/types/standup';

interface Props {
  asks: StandupConsolidatedAsk[];
}

const kindMeta: Record<
  StandupConsolidatedAsk['kind'],
  { icon: typeof AlertTriangle; label: string; tone: string }
> = {
  'log-time': {
    icon: Clock,
    label: 'Log missing time',
    tone: 'text-red-600 dark:text-red-400',
  },
  'reconcile-clickup': {
    icon: AlertTriangle,
    label: 'Reconcile ClickUp',
    tone: 'text-amber-600 dark:text-amber-400',
  },
  'dedupe-parents': {
    icon: Copy,
    label: 'Dedupe parents',
    tone: 'text-purple-600 dark:text-purple-400',
  },
  'estimate-schedule': {
    icon: Target,
    label: 'Estimate + schedule',
    tone: 'text-blue-600 dark:text-blue-400',
  },
};

export function StandupAsksSection({ asks }: Props) {
  if (asks.length === 0) {
    return (
      <section className="rounded-md border border-emerald-200 bg-emerald-50/40 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-900/10 dark:text-emerald-300">
        No consolidated asks — everything looks clean.
      </section>
    );
  }

  return (
    <section className="rounded-md border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <header className="flex items-center gap-2 border-b border-gray-200 px-4 py-2.5 dark:border-gray-800">
        <GitMerge size={14} className="shrink-0 text-gray-500" />
        <h2 className="text-sm font-medium text-gray-900 dark:text-gray-100">Today's asks</h2>
        <span className="ml-auto text-xs text-gray-500">{asks.length} items</span>
      </header>
      <ol className="divide-y divide-gray-100 dark:divide-gray-800">
        {asks.map((a, i) => {
          const meta = kindMeta[a.kind];
          const Icon = meta.icon;
          return (
            <li
              key={`${a.kind}-${a.userUuid ?? 'global'}-${i}`}
              className="flex items-start gap-2.5 px-4 py-2.5 text-sm"
            >
              <span className="mt-0.5 shrink-0 text-xs font-mono text-gray-400">{i + 1}.</span>
              <Icon size={14} className={`mt-0.5 shrink-0 ${meta.tone}`} />
              <div className="min-w-0 flex-1">
                <div className={`text-[11px] font-medium uppercase tracking-wide ${meta.tone}`}>
                  {meta.label}
                </div>
                <p className="text-sm text-gray-800 dark:text-gray-200">{a.message}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

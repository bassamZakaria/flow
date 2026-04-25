import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Clock, Copy, GitMerge, Target } from 'lucide-react';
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

const KIND_ORDER: StandupConsolidatedAsk['kind'][] = [
  'log-time',
  'reconcile-clickup',
  'dedupe-parents',
  'estimate-schedule',
];

export function StandupAsksSection({ asks }: Props) {
  if (asks.length === 0) {
    return (
      <section className="rounded-md border border-emerald-200 bg-emerald-50/40 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-900/10 dark:text-emerald-300">
        No consolidated asks — everything looks clean.
      </section>
    );
  }

  // Group asks by kind, preserving original index for stable display
  const grouped = new Map<StandupConsolidatedAsk['kind'], StandupConsolidatedAsk[]>();
  for (const a of asks) {
    if (!grouped.has(a.kind)) grouped.set(a.kind, []);
    grouped.get(a.kind)!.push(a);
  }
  const orderedKinds = KIND_ORDER.filter((k) => grouped.has(k));

  return (
    <section className="rounded-md border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <header className="flex items-center gap-2 border-b border-gray-200 px-4 py-2.5 dark:border-gray-800">
        <GitMerge size={14} className="shrink-0 text-gray-500" />
        <h2 className="text-sm font-medium text-gray-900 dark:text-gray-100">Today's asks</h2>
        <span className="ml-auto text-xs text-gray-500">{asks.length} items</span>
      </header>
      <div className="divide-y divide-gray-100 dark:divide-gray-800">
        {orderedKinds.map((kind) => (
          <AskGroup key={kind} kind={kind} items={grouped.get(kind)!} />
        ))}
      </div>
    </section>
  );
}

function AskGroup({ kind, items }: { kind: StandupConsolidatedAsk['kind']; items: StandupConsolidatedAsk[] }) {
  const meta = kindMeta[kind];
  const Icon = meta.icon;
  // Collapse groups with more than 3 items by default to keep the page scannable
  const [expanded, setExpanded] = useState(items.length <= 3);

  return (
    <div>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800/40"
        aria-expanded={expanded}
      >
        {expanded ? (
          <ChevronDown size={14} className="shrink-0 text-slate-400 dark:text-slate-500" />
        ) : (
          <ChevronRight size={14} className="shrink-0 text-slate-400 dark:text-slate-500" />
        )}
        <Icon size={14} className={`shrink-0 ${meta.tone}`} />
        <span className={`text-[11px] font-medium uppercase tracking-wide ${meta.tone}`}>{meta.label}</span>
        <span className="ml-auto text-xs text-gray-500">{items.length}</span>
      </button>
      {expanded && (
        <ol className="divide-y divide-gray-100 dark:divide-gray-800">
          {items.map((a, i) => (
            <li
              key={`${a.kind}-${a.userUuid ?? 'global'}-${i}`}
              className="flex items-start gap-2.5 px-4 py-2 pl-12 text-sm"
            >
              <span className="mt-0.5 shrink-0 text-xs font-mono text-gray-400">{i + 1}.</span>
              <p className="min-w-0 flex-1 text-sm text-gray-800 dark:text-gray-200">{a.message}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

import { ReactNode } from 'react';
import { Icon } from '@/ui/atoms';

export interface TaskFeedLaneProps {
  laneKey: string;
  label: string;
  count: number;
  collapsed: boolean;
  onToggle: () => void;
  /** Optional accent dot color for the lane (e.g. status color). */
  accentClassName?: string;
  /** Trailing controls — typically the inline-create button. */
  trailing?: ReactNode;
  children: ReactNode;
}

export function TaskFeedLane({
  label,
  count,
  collapsed,
  onToggle,
  accentClassName,
  trailing,
  children,
}: TaskFeedLaneProps) {
  return (
    <section className="mb-3" aria-label={`${label} lane`}>
      <header
        className="sticky top-0 z-10 flex items-center gap-2 border-b border-slate-200 bg-white/95 px-3 py-1.5 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95"
      >
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          className="flex items-center gap-1.5 rounded px-1 py-0.5 text-xs font-semibold uppercase tracking-wider text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-slate-100"
        >
          <Icon name={collapsed ? 'ChevronRight' : 'ChevronDown'} size={12} />
          {accentClassName && (
            <span className={['inline-block h-2 w-2 rounded-full', accentClassName].join(' ')} aria-hidden />
          )}
          <span>{label}</span>
          <span className="font-normal text-slate-400 dark:text-slate-500">{count}</span>
        </button>
        <div className="ml-auto flex items-center gap-1">{trailing}</div>
      </header>
      {!collapsed && <div role="rowgroup">{children}</div>}
    </section>
  );
}

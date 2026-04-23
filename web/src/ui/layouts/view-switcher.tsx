import { Link } from 'react-router-dom';
import { BarChart3, Calendar, List, Trello } from 'lucide-react';
import { useFeatureFlags } from '@/core/hooks/use-feature-flags';
import clsx from 'clsx';

type View = 'board' | 'list' | 'gantt' | 'calendar';

interface Props {
  projectUuid: string;
  current: View;
}

const VIEWS: { view: View; label: string; icon: typeof List; flag?: 'ganttEnabled' }[] = [
  { view: 'board', label: 'Board', icon: Trello },
  { view: 'list', label: 'List', icon: List },
  { view: 'gantt', label: 'Gantt', icon: BarChart3, flag: 'ganttEnabled' },
  { view: 'calendar', label: 'Calendar', icon: Calendar },
];

/**
 * ClickUp-style segmented view switcher — a single pill with an internal
 * white-highlighted "current" segment, flanked by ghost links to the
 * sibling views.
 */
export function ViewSwitcher({ projectUuid, current }: Props) {
  const flags = useFeatureFlags();
  const visible = VIEWS.filter(({ flag }) => !flag || flags[flag]);

  return (
    <div
      className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-slate-100 p-0.5 dark:bg-slate-800"
      role="tablist"
      aria-label="View switcher"
    >
      {visible.map(({ view, label, icon: Icon }) => {
        const isCurrent = view === current;
        const href = `/${view}/${projectUuid}`;
        const classes = clsx(
          'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap',
          isCurrent
            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
        );
        if (isCurrent) {
          return (
            <span key={view} className={classes} role="tab" aria-selected="true">
              <Icon size={13} />
              <span className="hidden sm:inline">{label}</span>
            </span>
          );
        }
        return (
          <Link key={view} to={href} className={classes} role="tab" aria-selected="false">
            <Icon size={13} />
            <span className="hidden sm:inline">{label}</span>
          </Link>
        );
      })}
    </div>
  );
}

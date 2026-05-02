import { Link, useLocation } from 'react-router-dom';
import { Icon, type IconName } from '@/ui/atoms';

interface Props {
  projectUuid: string;
}

const VIEWS: Array<{ key: string; label: string; icon: IconName; path: string }> = [
  { key: 'board', label: 'Board', icon: 'LayoutGrid', path: 'board' },
  { key: 'list', label: 'List', icon: 'List', path: 'list' },
  { key: 'calendar', label: 'Calendar', icon: 'Calendar', path: 'calendar' },
  { key: 'gantt', label: 'Gantt', icon: 'BarChart3', path: 'gantt' },
  { key: 'mindmap', label: 'Mind Map', icon: 'Network', path: 'mindmap' },
];

/**
 * Segmented toggle for switching between board / list / calendar / gantt
 * views of the same project. Renders as a pill of buttons; the current view
 * is inferred from `location.pathname` so the active state stays in sync.
 */
export function ProjectViewSwitcher({ projectUuid }: Props) {
  const { pathname } = useLocation();
  const active = VIEWS.find((v) => pathname.startsWith(`/${v.path}/`))?.key;

  return (
    <div
      className="inline-flex shrink-0 items-center rounded-md border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800"
      role="tablist"
      aria-label="Project view"
      data-cy="project-view-switcher"
    >
      {VIEWS.map(({ key, label, icon, path }) => {
        const isActive = active === key;
        return (
          <Link
            key={key}
            to={`/${path}/${projectUuid}`}
            role="tab"
            aria-selected={isActive}
            aria-label={label}
            title={label}
            data-cy={`project-view-${key}`}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              isActive
                ? 'bg-brand-500/10 text-brand-600 dark:text-brand-400'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200'
            }`}
          >
            <Icon name={icon} size={13} />
            <span className="hidden sm:inline">{label}</span>
          </Link>
        );
      })}
    </div>
  );
}

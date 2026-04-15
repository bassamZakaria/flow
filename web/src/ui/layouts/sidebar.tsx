import { Link, useLocation } from 'react-router-dom';
import { CalendarClock, Clock, Download, FolderOpen, LayoutDashboard, Star, Users, X } from 'lucide-react';
import clsx from 'clsx';
import { useRecents } from '@/core/hooks/use-recents';
import { useFavorites } from '@/core/hooks/use-favorites';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projects', label: 'Projects', icon: FolderOpen },
  { to: '/timesheets', label: 'Timesheets', icon: Clock },
  { to: '/workload', label: 'Workload', icon: Users },
  { to: '/standup', label: 'Daily Standup', icon: CalendarClock },
  { to: '/import', label: 'Import ClickUp', icon: Download },
];

export function Sidebar() {
  const location = useLocation();
  const { items: favorites, removeFavorite } = useFavorites();
  const { items: recents } = useRecents();

  return (
    <aside className="flex h-full w-56 flex-col border-r border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="flex h-14 items-center gap-2 border-b border-slate-200 px-4 dark:border-slate-700">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-brand text-sm font-bold text-white">
          F
        </div>
        <span className="text-lg font-semibold text-slate-900 dark:text-white">FlowPilot</span>
      </div>

      <nav className="flex-1 overflow-y-auto p-3" aria-label="Main navigation">
        <ul className="space-y-1" role="list">
          {NAV.map(({ to, label, icon: Icon }) => {
            const active = location.pathname.startsWith(to);
            return (
              <li key={to}>
                <Link
                  to={to}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-brand',
                    active
                      ? 'bg-brand-500/10 text-brand-400'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
                  )}
                >
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Favorites */}
        {favorites.length > 0 && (
          <div className="mt-4">
            <div className="mb-1 flex items-center gap-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              <Star size={12} aria-hidden="true" />
              Favorites
            </div>
            <ul className="space-y-0.5" role="list">
              {favorites.map((fav) => {
                const active = location.pathname === fav.path;
                return (
                  <li key={fav.path} className="group">
                    <div className="flex items-center">
                      <Link
                        to={fav.path}
                        className={clsx(
                          'flex flex-1 items-center gap-2 truncate rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                          active
                            ? 'bg-brand-500/10 text-brand-400'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
                        )}
                      >
                        <Star size={12} className="shrink-0 fill-amber-400 text-amber-400" aria-hidden="true" />
                        <span className="truncate">{fav.label}</span>
                      </Link>
                      <button
                        onClick={() => removeFavorite(fav.path)}
                        className="mr-1 hidden rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-red-500 group-hover:block dark:hover:bg-slate-700 dark:hover:text-red-400"
                        aria-label={`Remove ${fav.label} from favorites`}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Recents */}
        {recents.length > 0 && (
          <div className="mt-4">
            <div className="mb-1 flex items-center gap-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              <Clock size={12} aria-hidden="true" />
              Recent
            </div>
            <ul className="space-y-0.5" role="list">
              {recents.map((item) => {
                const active = location.pathname === item.path;
                return (
                  <li key={item.path}>
                    <Link
                      to={item.path}
                      className={clsx(
                        'flex items-center gap-2 truncate rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                        active
                          ? 'bg-brand-500/10 text-brand-400'
                          : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200',
                      )}
                    >
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </nav>

      <div className="border-t border-slate-200 p-3 text-xs text-slate-400 dark:border-slate-700 dark:text-slate-500">
        v0.1.0
      </div>
    </aside>
  );
}

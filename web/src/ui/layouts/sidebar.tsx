import { Link, useLocation } from 'react-router-dom';
import { CalendarClock, Clock, Download, FolderOpen, LayoutDashboard } from 'lucide-react';
import clsx from 'clsx';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projects', label: 'Projects', icon: FolderOpen },
  { to: '/timesheets', label: 'Timesheets', icon: Clock },
  { to: '/standup', label: 'Daily Standup', icon: CalendarClock },
  { to: '/import', label: 'Import ClickUp', icon: Download },
];

export function Sidebar() {
  const location = useLocation();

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
      </nav>

      <div className="border-t border-slate-200 p-3 text-xs text-slate-400 dark:border-slate-700 dark:text-slate-500">
        v0.1.0
      </div>
    </aside>
  );
}

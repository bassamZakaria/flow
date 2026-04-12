import { Link, useLocation } from 'react-router-dom';
import { Download, FolderOpen, LayoutDashboard, List, Trello } from 'lucide-react';
import clsx from 'clsx';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projects', label: 'Projects', icon: FolderOpen },
  { to: '/import', label: 'Import from ClickUp', icon: Download },
];

export function Sidebar() {
  const location = useLocation();

  return (
    <aside className="flex h-full w-56 flex-col border-r border-slate-200 bg-white">
      <div className="flex h-14 items-center gap-2 border-b border-slate-200 px-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-brand text-sm font-bold text-white">
          F
        </div>
        <span className="text-lg font-semibold text-slate-900">FlowPilot</span>
      </div>

      <nav className="flex-1 p-3">
        <ul className="space-y-1">
          {NAV.map(({ to, label, icon: Icon }) => {
            const active = location.pathname.startsWith(to);
            return (
              <li key={to}>
                <Link
                  to={to}
                  className={clsx(
                    'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                    active
                      ? 'bg-brand-50 text-brand-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )}
                >
                  <Icon size={18} />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-slate-200 p-3 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <Trello size={14} />
          <List size={14} />
        </div>
        <div className="mt-2">v0.1.0 · MVP</div>
      </div>
    </aside>
  );
}

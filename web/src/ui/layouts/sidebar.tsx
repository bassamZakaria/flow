import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CalendarClock, ChevronDown, ChevronRight, Clock, Download, FolderOpen, Layers, LayoutDashboard, Star, Tag, Users, Users2, X } from 'lucide-react';
import clsx from 'clsx';
import { useRecents } from '@/core/hooks/use-recents';
import { useFavorites } from '@/core/hooks/use-favorites';
import { useWorkspaces } from '@/core/hooks/use-workspaces';
import { useHierarchy } from '@/core/hooks/use-spaces';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projects', label: 'Projects', icon: FolderOpen },
  { to: '/timesheets', label: 'Timesheets', icon: Clock },
  { to: '/squads', label: 'Squads', icon: Users2 },
  { to: '/workload', label: 'Workload', icon: Users },
  { to: '/standup', label: 'Daily Standup', icon: CalendarClock },
  { to: '/labels', label: 'Labels', icon: Tag },
  { to: '/members', label: 'Members', icon: Users },
  { to: '/import', label: 'Import ClickUp', icon: Download },
];

export function Sidebar() {
  const location = useLocation();
  const { items: favorites, removeFavorite } = useFavorites();
  const { items: recents } = useRecents();
  const { data: wsData } = useWorkspaces();
  const ws = wsData?.items?.[0];
  const { data: hierarchyData } = useHierarchy(ws?.uuid);

  return (
    <aside data-cy="sidebar" className="flex h-full w-56 flex-col border-r border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="flex h-14 items-center gap-2 border-b border-slate-200 px-4 dark:border-slate-700">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-brand text-sm font-bold text-white">
          F
        </div>
        <span className="text-lg font-semibold text-slate-900 dark:text-white">FlowPilot</span>
      </div>

      <nav data-cy="main-nav" className="flex-1 overflow-y-auto p-3" aria-label="Main navigation">
        <ul className="space-y-1" role="list">
          {NAV.map(({ to, label, icon: Icon }) => {
            const active = location.pathname.startsWith(to);
            return (
              <li key={to}>
                <Link
                  to={to}
                  data-cy={`nav-${label.toLowerCase().replace(/\s+/g, '-')}`}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'flex items-center gap-3 rounded-md px-3 py-3 sm:py-2 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-brand',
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

        {/* Spaces */}
        {hierarchyData && hierarchyData.spaces.length > 0 && (
          <div className="mt-4">
            <div className="mb-1 flex items-center gap-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              <Layers size={12} aria-hidden="true" />
              Spaces
            </div>
            <ul className="space-y-0.5" role="list">
              {hierarchyData.spaces.map((space) => (
                <SidebarSpaceItem key={space.uuid} space={space} currentPath={location.pathname} />
              ))}
            </ul>
          </div>
        )}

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

function SidebarSpaceItem({
  space,
  currentPath,
}: {
  space: { uuid: string; name: string; color: string; folders: { uuid: string; name: string; projects: { uuid: string; name: string; key: string }[] }[]; projects: { uuid: string; name: string; key: string }[] };
  currentPath: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const allProjects = [
    ...space.projects,
    ...space.folders.flatMap((f) => f.projects),
  ];

  return (
    <li>
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
      >
        {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <span className="h-2 w-2 rounded-full shrink-0" style={{ background: space.color }} aria-hidden />
        <span className="truncate">{space.name}</span>
        <span className="ml-auto text-[10px] text-slate-400 dark:text-slate-500">{allProjects.length}</span>
      </button>
      {expanded && allProjects.length > 0 && (
        <ul className="ml-4 space-y-0.5" role="list">
          {allProjects.map((p) => {
            const href = `/board/${p.uuid}`;
            const active = currentPath === href;
            return (
              <li key={p.uuid}>
                <Link
                  to={href}
                  className={clsx(
                    'flex items-center gap-2 truncate rounded-md px-3 py-1 text-xs transition-colors',
                    active
                      ? 'bg-brand-500/10 text-brand-400 font-medium'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200',
                  )}
                >
                  <span className="truncate">{p.name}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

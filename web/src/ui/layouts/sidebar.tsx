import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CalendarClock, CalendarDays, ChevronDown, ChevronRight, Clock, Download, FileText, FolderClosed, FolderOpen, Layers, LayoutDashboard, Plane, Star, Tag, Users, Users2, X } from 'lucide-react';
import clsx from 'clsx';
import { useRecents } from '@/core/hooks/use-recents';
import { useFavorites } from '@/core/hooks/use-favorites';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useHierarchy } from '@/core/hooks/use-spaces';
import { useFeatureFlags } from '@/core/hooks/use-feature-flags';
import type { FeatureFlags } from '@/core/api/endpoints/feature-flags.api';
import type { HierarchySpace } from '@/core/api/endpoints/spaces.api';
import type { Project, Folder } from '@/core/types/domain';
import { WorkspaceSwitcher } from './workspace-switcher';

type BooleanFlagKey = Exclude<
  {
    [K in keyof FeatureFlags]: FeatureFlags[K] extends boolean ? K : never;
  }[keyof FeatureFlags],
  undefined
>;

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  flag?: BooleanFlagKey;
}

const NAV: NavItem[] = [
  { to: '/dashboard',   label: 'Dashboard',       icon: LayoutDashboard },
  { to: '/projects',    label: 'Projects',        icon: FolderOpen },
  { to: '/timesheets',  label: 'Timesheets',      icon: Clock, flag: 'timesheetsEnabled' },
  { to: '/squads',      label: 'Squads',          icon: Users2, flag: 'squadsEnabled' },
  { to: '/workload',    label: 'Workload',        icon: Users, flag: 'workloadEnabled' },
  { to: '/standup',     label: 'Daily Standup',   icon: CalendarClock, flag: 'standupEnabled' },
  { to: '/labels',      label: 'Labels',          icon: Tag },
  { to: '/members',     label: 'Members',         icon: Users },
  { to: '/import',      label: 'Import ClickUp',  icon: Download, flag: 'importEnabled' },
];

const HR_NAV: NavItem[] = [
  { to: '/hr/requests', label: 'My Time Off',   icon: Plane, flag: 'hrEnabled' },
  { to: '/hr/calendar', label: 'Team Calendar', icon: CalendarDays, flag: 'hrEnabled' },
];

export function Sidebar() {
  const location = useLocation();
  const { items: favorites, removeFavorite } = useFavorites();
  const { items: recents } = useRecents();
  const { workspace: ws } = useCurrentWorkspace();
  const { data: hierarchyData } = useHierarchy(ws?.uuid);
  const flags = useFeatureFlags();
  const visibleNav = NAV.filter((n) => !n.flag || flags[n.flag]);
  const visibleHrNav = HR_NAV.filter((n) => !n.flag || flags[n.flag]);

  return (
    <aside data-cy="sidebar" className="flex h-full w-56 flex-col border-r border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="flex h-14 items-center border-b border-slate-200 px-2 dark:border-slate-700">
        <WorkspaceSwitcher />
      </div>

      <nav data-cy="main-nav" className="flex-1 overflow-y-auto px-2 py-2" aria-label="Main navigation">
        <ul className="space-y-0.5" role="list">
          {visibleNav.map(({ to, label, icon: Icon }) => {
            const active = location.pathname.startsWith(to);
            return (
              <li key={to}>
                <Link
                  to={to}
                  data-cy={`nav-${label.toLowerCase().replace(/\s+/g, '-')}`}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-brand',
                    active
                      ? 'bg-brand-500/10 text-brand-400'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
                  )}
                >
                  <Icon size={15} aria-hidden="true" />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>

        {/* HR */}
        {visibleHrNav.length > 0 && (
        <div className="mt-4">
          <div className="mb-1 flex items-center gap-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            <Plane size={11} aria-hidden="true" />
            HR
          </div>
          <ul className="space-y-0.5" role="list">
            {visibleHrNav.map(({ to, label, icon: Icon }) => {
              const active = location.pathname.startsWith(to);
              return (
                <li key={to}>
                  <Link
                    to={to}
                    data-cy={`nav-${label.toLowerCase().replace(/\s+/g, '-')}`}
                    aria-current={active ? 'page' : undefined}
                    className={clsx(
                      'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-brand',
                      active
                        ? 'bg-brand-500/10 text-brand-400'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
                    )}
                  >
                    <Icon size={15} aria-hidden="true" />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        )}

        {/* Spaces — full hierarchy: Space → Folder → Project */}
        {hierarchyData && hierarchyData.spaces.length > 0 && (
          <div data-cy="sidebar-spaces" className="mt-4">
            <h3
              id="sidebar-heading-spaces"
              className="mb-1 flex items-center gap-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500"
            >
              <Layers size={12} aria-hidden="true" />
              Spaces
            </h3>
            <ul className="space-y-0.5" role="list" aria-labelledby="sidebar-heading-spaces">
              {hierarchyData.spaces.map((space) => (
                <SidebarSpaceItem key={space.uuid} space={space} currentPath={location.pathname} />
              ))}
            </ul>
          </div>
        )}

        {/* Favorites */}
        {favorites.length > 0 && (
          <div className="mt-4">
            <h3
              id="sidebar-heading-favorites"
              className="mb-1 flex items-center gap-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500"
            >
              <Star size={12} aria-hidden="true" />
              Favorites
            </h3>
            <KeyNavList ariaLabelledBy="sidebar-heading-favorites" data-cy="sidebar-favorites">
              {favorites.map((fav) => {
                const active = location.pathname === fav.path;
                return (
                  <li key={fav.path} className="group">
                    <div className="flex items-center">
                      <Link
                        to={fav.path}
                        data-cy="sidebar-favorite-link"
                        data-keynav-item
                        className={clsx(
                          'flex flex-1 items-center gap-2 truncate rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-brand',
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
                        data-cy="sidebar-favorite-remove"
                        className="mr-1 rounded p-0.5 text-slate-400 opacity-60 transition hover:bg-slate-200 hover:text-red-500 hover:opacity-100 dark:hover:bg-slate-700 dark:hover:text-red-400"
                        aria-label={`Remove ${fav.label} from favorites`}
                        title={`Remove ${fav.label} from favorites`}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </KeyNavList>
          </div>
        )}

        {/* Recents */}
        {recents.length > 0 && (
          <div className="mt-4">
            <h3
              id="sidebar-heading-recents"
              className="mb-1 flex items-center gap-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500"
            >
              <Clock size={12} aria-hidden="true" />
              Recent
            </h3>
            <KeyNavList ariaLabelledBy="sidebar-heading-recents" data-cy="sidebar-recents">
              {recents.map((item) => {
                const active = location.pathname === item.path;
                return (
                  <li key={item.path}>
                    <Link
                      to={item.path}
                      data-keynav-item
                      className={clsx(
                        'flex items-center gap-2 truncate rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-brand',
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
            </KeyNavList>
          </div>
        )}
      </nav>

      <div className="border-t border-slate-200 p-3 text-xs text-slate-400 dark:border-slate-700 dark:text-slate-500">
        v0.1.0
      </div>
    </aside>
  );
}

/**
 * Accessible list wrapper with keyboard arrow-key navigation between focusable items.
 * Items must carry the `data-keynav-item` attribute.
 */
function KeyNavList({
  children,
  ariaLabelledBy,
  'data-cy': dataCy,
}: {
  children: ReactNode;
  ariaLabelledBy?: string;
  'data-cy'?: string;
}) {
  const listRef = useRef<HTMLUListElement>(null);

  function handleKeyDown(e: KeyboardEvent<HTMLUListElement>) {
    if (!listRef.current) return;
    const items = Array.from(
      listRef.current.querySelectorAll<HTMLElement>('[data-keynav-item]'),
    );
    if (items.length === 0) return;
    const activeIndex = items.indexOf(document.activeElement as HTMLElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = activeIndex < 0 ? 0 : Math.min(activeIndex + 1, items.length - 1);
      items[next]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = activeIndex < 0 ? items.length - 1 : Math.max(activeIndex - 1, 0);
      items[next]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  }

  return (
    <ul
      ref={listRef}
      className="space-y-0.5"
      role="list"
      aria-labelledby={ariaLabelledBy}
      onKeyDown={handleKeyDown}
      data-cy={dataCy}
    >
      {children}
    </ul>
  );
}

function SidebarSpaceItem({
  space,
  currentPath,
}: {
  space: HierarchySpace;
  currentPath: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const totalProjects =
    space.projects.length +
    space.folders.reduce((sum, f) => sum + f.projects.length, 0);

  return (
    <li data-cy={`sidebar-space-${space.uuid}`}>
      <button
        data-cy={`sidebar-space-toggle-${space.uuid}`}
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        aria-label={`${expanded ? 'Collapse' : 'Expand'} space ${space.name}`}
      >
        {expanded ? <ChevronDown size={12} aria-hidden="true" /> : <ChevronRight size={12} aria-hidden="true" />}
        <span className="h-2 w-2 rounded-full shrink-0" style={{ background: space.color }} aria-hidden />
        <span className="truncate">{space.name}</span>
        <span className="ml-auto text-[10px] text-slate-400 dark:text-slate-500">{totalProjects}</span>
      </button>
      {expanded && (
        <ul className="ml-3 space-y-0.5" role="list">
          {/* Folders */}
          {space.folders.map((folder) => (
            <SidebarFolderItem
              key={folder.uuid}
              folder={folder}
              currentPath={currentPath}
            />
          ))}
          {/* Folderless projects */}
          {space.projects.map((project) => (
            <SidebarProjectItem
              key={project.uuid}
              project={project}
              currentPath={currentPath}
              indent={1}
            />
          ))}
          {totalProjects === 0 && (
            <li className="px-3 py-1 text-[10px] text-slate-400 dark:text-slate-500">No projects</li>
          )}
        </ul>
      )}
    </li>
  );
}

function SidebarFolderItem({
  folder,
  currentPath,
}: {
  folder: Folder & { projects: Project[] };
  currentPath: string;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <li data-cy={`sidebar-folder-${folder.uuid}`}>
      <button
        data-cy={`sidebar-folder-toggle-${folder.uuid}`}
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center gap-2 rounded-md px-3 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        aria-label={`${expanded ? 'Collapse' : 'Expand'} folder ${folder.name}`}
      >
        {expanded ? <ChevronDown size={10} aria-hidden="true" /> : <ChevronRight size={10} aria-hidden="true" />}
        {expanded ? (
          <FolderOpen size={12} className="shrink-0 text-amber-500" aria-hidden="true" />
        ) : (
          <FolderClosed size={12} className="shrink-0 text-amber-500" aria-hidden="true" />
        )}
        <span className="truncate">{folder.name}</span>
        <span className="ml-auto text-[10px] text-slate-400 dark:text-slate-500">{folder.projects.length}</span>
      </button>
      {expanded && (
        <ul className="ml-3 space-y-0.5" role="list">
          {folder.projects.map((project) => (
            <SidebarProjectItem
              key={project.uuid}
              project={project}
              currentPath={currentPath}
              indent={2}
            />
          ))}
          {folder.projects.length === 0 && (
            <li className="px-3 py-1 text-[10px] text-slate-400 dark:text-slate-500">Empty folder</li>
          )}
        </ul>
      )}
    </li>
  );
}

function SidebarProjectItem({
  project,
  currentPath,
  indent,
}: {
  project: Project;
  currentPath: string;
  indent: number;
}) {
  const href = `/board/${project.uuid}`;
  const active = currentPath === href || currentPath === `/list/${project.uuid}` || currentPath === `/gantt/${project.uuid}` || currentPath === `/calendar/${project.uuid}`;

  return (
    <li data-cy={`sidebar-project-${project.uuid}`}>
      <Link
        to={href}
        data-cy={`sidebar-project-link-${project.uuid}`}
        className={clsx(
          'flex items-center gap-2 truncate rounded-md py-1 text-xs transition-colors',
          indent === 1 ? 'px-3' : 'px-3 ml-2',
          active
            ? 'bg-brand-500/10 text-brand-400 font-medium'
            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200',
        )}
        aria-label={`Open project ${project.name}`}
      >
        <FileText size={12} className="shrink-0" aria-hidden="true" />
        <span className="truncate">{project.name}</span>
      </Link>
    </li>
  );
}

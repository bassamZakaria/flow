import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CalendarClock, CalendarDays, Clock, Download, Globe, Inbox, Layers, LayoutDashboard, Plane, ScrollText, Search, Shield, Star, Trash2, Users, Users2, Workflow } from 'lucide-react';
import { Icon } from '@/ui/atoms';
import clsx from 'clsx';
import { useRecents } from '@/core/hooks/use-recents';
import { useFavorites } from '@/core/hooks/use-favorites';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useHierarchy } from '@/core/hooks/use-spaces';
import { useFeatureFlags } from '@/core/hooks/use-feature-flags';
import { useAuth } from '@/core/hooks/use-auth';
import { useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import { useWorkspacePermissions } from '@/core/hooks/use-permissions';
import { PermissionKey } from '@/core/types/permission';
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
  requiresSettingsView?: boolean;
  requiresWorkflowsView?: boolean;
}

interface NavGroup {
  label: string;
  iconName: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    iconName: 'LayoutDashboard',
    items: [
      { to: '/dashboard',  label: 'Dashboard',     icon: LayoutDashboard },
      { to: '/standup',    label: 'Daily Standup', icon: CalendarClock, flag: 'standupEnabled' },
      { to: '/timesheets', label: 'Timesheets',    icon: Clock, flag: 'timesheetsEnabled' },
      { to: '/workflows',  label: 'Workflows',     icon: Workflow, requiresWorkflowsView: true },
      { to: '/inbox',      label: 'Inbox',         icon: Inbox },
    ],
  },
  {
    label: 'Browse',
    iconName: 'Search',
    items: [
      { to: '/search',     label: 'Search',     icon: Search },
      { to: '/everything', label: 'Everything', icon: Globe },
      { to: '/spaces',     label: 'Spaces',     icon: Layers },
    ],
  },
  {
    label: 'Team',
    iconName: 'Users',
    items: [
      { to: '/members',  label: 'Members',  icon: Users },
      { to: '/squads',   label: 'Squads',   icon: Users2, flag: 'squadsEnabled' },
      { to: '/workload', label: 'Workload', icon: Users, flag: 'workloadEnabled' },
    ],
  },
  {
    label: 'HR',
    iconName: 'Plane',
    items: [
      { to: '/hr/requests', label: 'My Time Off',   icon: Plane, flag: 'hrEnabled' },
      { to: '/hr/calendar', label: 'Team Calendar', icon: CalendarDays, flag: 'hrEnabled' },
    ],
  },
  {
    label: 'Admin',
    iconName: 'Shield',
    items: [
      { to: '/workspace/settings/permissions', label: 'Permissions', icon: Shield, requiresSettingsView: true },
      { to: '/workspace/settings/audit-log',   label: 'Audit log',   icon: ScrollText, requiresSettingsView: true },
    ],
  },
  {
    label: 'Utilities',
    iconName: 'Download',
    items: [
      { to: '/import', label: 'Import ClickUp', icon: Download, flag: 'importEnabled' },
      { to: '/trash',  label: 'Trash',          icon: Trash2 },
    ],
  },
];

// Tailwind classes for a nav link — extracted so every level of the sidebar
// gets the same active/inactive/hover treatment without copy-paste drift.
const NAV_LINK_BASE = 'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400';
const NAV_LINK_ACTIVE = 'bg-white/10 text-white shadow-inner shadow-white/5';
const NAV_LINK_IDLE = 'text-slate-300 hover:bg-white/5 hover:text-white';

const SUB_LINK_BASE = 'flex items-center gap-2 rounded-md px-3 py-1 text-xs transition-colors';
const SUB_LINK_ACTIVE = 'bg-white/10 text-white font-medium';
const SUB_LINK_IDLE = 'text-slate-400 hover:bg-white/5 hover:text-slate-100';

const SECTION_LABEL = 'mb-1 flex items-center gap-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400';

export function Sidebar() {
  const location = useLocation();
  const { items: favorites, removeFavorite } = useFavorites();
  const { items: recents, pruneToKnownProjects } = useRecents();
  const { workspace: ws } = useCurrentWorkspace();
  const { data: hierarchyData } = useHierarchy(ws?.uuid);
  const flags = useFeatureFlags();
  const { user } = useAuth();
  const { data: members } = useWorkspaceMembers(ws?.uuid);
  const currentMember = members?.find((m) => m.user?.uuid === user?.uuid);
  const { can } = useWorkspacePermissions(ws?.uuid, currentMember?.role);
  const canSettingsView = can(PermissionKey.SettingsView);
  const canWorkflowsView = can(PermissionKey.WorkflowsView);
  const isItemVisible = (n: NavItem) =>
    (!n.flag || flags[n.flag]) &&
    (!n.requiresSettingsView || canSettingsView) &&
    (!n.requiresWorkflowsView || canWorkflowsView);
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(isItemVisible),
  })).filter((group) => group.items.length > 0);

  // Prune Recent items pointing to projects that no longer exist (e.g. after a
  // DB reseed or project deletion). D-002.
  const knownProjectUuids = useMemo(() => {
    const set = new Set<string>();
    if (!hierarchyData) return set;
    for (const space of hierarchyData.spaces) {
      for (const project of space.projects ?? []) set.add(project.uuid);
      for (const folder of space.folders ?? []) {
        for (const project of folder.projects ?? []) set.add(project.uuid);
      }
    }
    return set;
  }, [hierarchyData]);
  useEffect(() => {
    if (!hierarchyData) return;
    pruneToKnownProjects(knownProjectUuids);
  }, [hierarchyData, knownProjectUuids, pruneToKnownProjects]);

  return (
    <aside
      data-cy="sidebar"
      className="flex h-full w-60 flex-col bg-slate-950 text-slate-300 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex h-14 items-center border-b border-slate-800 px-2">
        <WorkspaceSwitcher />
      </div>

      <nav data-cy="main-nav" className="flex-1 overflow-y-auto px-2 py-3" aria-label="Main navigation">
        {hierarchyData && hierarchyData.spaces.length > 0 && (
          <div data-cy="sidebar-spaces" className="mb-5">
            <h3 id="sidebar-heading-spaces" className={SECTION_LABEL}>
              <Icon name="Layers" size={10} />
              Spaces
            </h3>
            <ul className="space-y-0.5" role="list" aria-labelledby="sidebar-heading-spaces">
              {hierarchyData.spaces.map((space) => (
                <SidebarSpaceItem key={space.uuid} space={space} currentPath={location.pathname} />
              ))}
            </ul>
          </div>
        )}

        {visibleGroups.map((group, idx) => {
          const headingId = `sidebar-heading-${group.label.toLowerCase()}`;
          return (
            <div key={group.label} className={idx === 0 ? '' : 'mt-5'}>
              <h3 id={headingId} className={SECTION_LABEL}>
                <Icon name={group.iconName} size={10} />
                {group.label}
              </h3>
              <ul className="space-y-0.5" role="list" aria-labelledby={headingId}>
                {group.items.map(({ to, label, icon: NavIcon }) => {
                  const active = location.pathname.startsWith(to);
                  return (
                    <li key={to}>
                      <Link
                        to={to}
                        data-cy={`nav-${label.toLowerCase().replace(/\s+/g, '-')}`}
                        aria-current={active ? 'page' : undefined}
                        className={clsx(NAV_LINK_BASE, active ? NAV_LINK_ACTIVE : NAV_LINK_IDLE)}
                      >
                        <NavIcon size={15} aria-hidden="true" className="shrink-0" />
                        <span className="truncate">{label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}

        {favorites.length > 0 && (
          <div className="mt-5">
            <h3 id="sidebar-heading-favorites" className={SECTION_LABEL}>
              <Icon name="Star" size={10} />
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
                        className={clsx('flex-1 truncate', SUB_LINK_BASE, active ? SUB_LINK_ACTIVE : SUB_LINK_IDLE)}
                      >
                        <Icon name="Star" size={11} className="shrink-0 fill-amber-400 text-amber-400" />
                        <span className="truncate">{fav.label}</span>
                      </Link>
                      <button
                        onClick={() => removeFavorite(fav.path)}
                        data-cy="sidebar-favorite-remove"
                        className="mr-1 rounded p-0.5 text-slate-500 dark:text-slate-400 opacity-0 transition hover:bg-white/5 hover:text-red-400 group-hover:opacity-100"
                        aria-label={`Remove ${fav.label} from favorites`}
                        title={`Remove ${fav.label} from favorites`}
                      >
                        <Icon name="X" size={11} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </KeyNavList>
          </div>
        )}

        {recents.length > 0 && (
          <div className="mt-5">
            <h3 id="sidebar-heading-recents" className={SECTION_LABEL}>
              <Icon name="Clock" size={10} />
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
                      className={clsx(SUB_LINK_BASE, active ? SUB_LINK_ACTIVE : SUB_LINK_IDLE)}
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

      <div className="border-t border-slate-800 px-3 py-2 text-[10px] text-slate-500 dark:text-slate-400">
        v0.1.0
      </div>
    </aside>
  );
}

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
        className={clsx(SUB_LINK_BASE, 'w-full font-medium', SUB_LINK_IDLE)}
        aria-expanded={expanded}
      >
        {expanded ? <Icon name="ChevronDown" size={11} /> : <Icon name="ChevronRight" size={11} />}
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: space.color }} aria-hidden />
        <span className="truncate">{space.name}</span>
        <span className="ml-auto text-[10px] text-slate-500 dark:text-slate-400">{totalProjects}</span>
      </button>
      {expanded && (
        <ul className="ml-3 space-y-0.5" role="list">
          {space.folders.map((folder) => (
            <SidebarFolderItem
              key={folder.uuid}
              folder={folder}
              currentPath={currentPath}
            />
          ))}
          {space.projects.map((project) => (
            <SidebarProjectItem
              key={project.uuid}
              project={project}
              currentPath={currentPath}
              indent={1}
            />
          ))}
          {totalProjects === 0 && (
            <li className="px-3 py-1 text-[10px] text-slate-500 dark:text-slate-400">No projects</li>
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
        className={clsx(SUB_LINK_BASE, 'w-full', SUB_LINK_IDLE)}
        aria-label={`${expanded ? 'Collapse' : 'Expand'} folder ${folder.name}`}
      >
        {expanded ? <Icon name="ChevronDown" size={10} /> : <Icon name="ChevronRight" size={10} />}
        {expanded ? (
          <Icon name="FolderOpen" size={11} className="shrink-0 text-amber-400" />
        ) : (
          <Icon name="FolderClosed" size={11} className="shrink-0 text-amber-400" />
        )}
        <span className="truncate">{folder.name}</span>
        <span className="ml-auto text-[10px] text-slate-500 dark:text-slate-400">{folder.projects.length}</span>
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
            <li className="px-3 py-1 text-[10px] text-slate-500 dark:text-slate-400">Empty folder</li>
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
  const href = `/list/${project.uuid}`;
  const active =
    currentPath.startsWith(`/list/${project.uuid}`) ||
    currentPath.startsWith(`/board/${project.uuid}`) ||
    currentPath.startsWith(`/gantt/${project.uuid}`) ||
    currentPath.startsWith(`/calendar/${project.uuid}`);

  return (
    <li data-cy={`sidebar-project-${project.uuid}`}>
      <Link
        to={href}
        data-cy={`sidebar-project-link-${project.uuid}`}
        className={clsx(
          SUB_LINK_BASE,
          indent === 1 ? '' : 'ml-2',
          active ? SUB_LINK_ACTIVE : SUB_LINK_IDLE,
        )}
        aria-label={`Open project ${project.name}`}
      >
        <Icon name="FileText" size={11} className="shrink-0" />
        <span className="truncate">{project.name}</span>
      </Link>
    </li>
  );
}

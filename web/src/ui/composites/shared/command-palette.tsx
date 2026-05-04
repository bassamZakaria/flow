import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  useId,
} from 'react';
import { Icon } from '@/ui/atoms';
import { useNavigate } from 'react-router-dom';
import { tasksApi, GlobalSearchResult } from '@/core/api/endpoints/tasks.api';
import { ConcludeDemoDialog } from '@/ui/composites/demo/conclude-demo-dialog';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface PaletteItem {
  id: string;
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  section: 'tasks' | 'projects' | 'comments' | 'navigation' | 'actions';
  onSelect: () => void;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When provided, the "Create new task" action opens this handler instead of navigating away. */
  onQuickCreateTask?: () => void;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEBOUNCE_MS = 250;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function CommandPalette({ open, onOpenChange, onQuickCreateTask }: Props) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const previousFocus = useRef<Element | null>(null);

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [concludeDemoOpen, setConcludeDemoOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<PaletteItem[]>([]);
  const [searching, setSearching] = useState(false);

  // ---------------------------------------------------------------------------
  // Navigation + action items (always shown)
  // ---------------------------------------------------------------------------

  const staticItems = useMemo<PaletteItem[]>(() => {
    const nav: PaletteItem[] = [
      {
        id: 'nav-dashboard',
        icon: <Icon name="LayoutDashboard" size="md" />,
        title: 'Dashboard',
        subtitle: 'Go to dashboard',
        section: 'navigation',
        onSelect: () => navigate('/dashboard'),
      },
      {
        id: 'nav-inbox',
        icon: <Icon name="Inbox" size="md" />,
        title: 'Inbox',
        subtitle: 'Notifications and reminders',
        section: 'navigation',
        onSelect: () => navigate('/inbox'),
      },
      {
        id: 'nav-search',
        icon: <Icon name="Search" size="md" />,
        title: 'Search',
        subtitle: 'Search tasks and projects',
        section: 'navigation',
        onSelect: () => navigate('/search'),
      },
      {
        id: 'nav-everything',
        icon: <Icon name="Globe" size="md" />,
        title: 'Everything',
        subtitle: 'All tasks across the workspace',
        section: 'navigation',
        onSelect: () => navigate('/everything'),
      },
      {
        id: 'nav-spaces',
        icon: <Icon name="FolderOpen" size="md" />,
        title: 'Spaces',
        subtitle: 'Browse all spaces',
        section: 'navigation',
        onSelect: () => navigate('/spaces'),
      },
      {
        id: 'nav-timesheets',
        icon: <Icon name="Clock" size="md" />,
        title: 'Timesheets',
        subtitle: 'Track time entries',
        section: 'navigation',
        onSelect: () => navigate('/timesheets'),
      },
      {
        id: 'nav-workload',
        icon: <Icon name="Users" size="md" />,
        title: 'Workload',
        subtitle: 'View team workload and capacity',
        section: 'navigation',
        onSelect: () => navigate('/workload'),
      },
      {
        id: 'nav-standup',
        icon: <Icon name="CalendarClock" size="md" />,
        title: 'Daily Standup',
        subtitle: 'View standup history',
        section: 'navigation',
        onSelect: () => navigate('/standup'),
      },
      {
        id: 'nav-squads',
        icon: <Icon name="Users2" size="md" />,
        title: 'Squads',
        subtitle: 'Manage team squads',
        section: 'navigation',
        onSelect: () => navigate('/squads'),
      },
      {
        id: 'nav-members',
        icon: <Icon name="Users" size="md" />,
        title: 'Members',
        subtitle: 'Workspace members and invitations',
        section: 'navigation',
        onSelect: () => navigate('/members'),
      },
      {
        id: 'nav-workflows',
        icon: <Icon name="Workflow" size="md" />,
        title: 'Workflows',
        subtitle: 'Configure task workflows',
        section: 'navigation',
        onSelect: () => navigate('/workflows'),
      },
      {
        id: 'nav-hr-requests',
        icon: <Icon name="Plane" size="md" />,
        title: 'My Time Off',
        subtitle: 'Request and view time off',
        section: 'navigation',
        onSelect: () => navigate('/hr/requests'),
      },
      {
        id: 'nav-hr-calendar',
        icon: <Icon name="CalendarDays" size="md" />,
        title: 'Team Calendar',
        subtitle: 'See who is out and when',
        section: 'navigation',
        onSelect: () => navigate('/hr/calendar'),
      },
      {
        id: 'nav-trash',
        icon: <Icon name="Trash2" size="md" />,
        title: 'Trash',
        subtitle: 'Recover deleted tasks',
        section: 'navigation',
        onSelect: () => navigate('/trash'),
      },
      {
        id: 'nav-import',
        icon: <Icon name="Download" size="md" />,
        title: 'Import ClickUp',
        subtitle: 'Import data from ClickUp',
        section: 'navigation',
        onSelect: () => navigate('/import'),
      },
      {
        id: 'nav-profile',
        icon: <Icon name="User" size="md" />,
        title: 'Profile & Preferences',
        subtitle: 'User settings and preferences',
        section: 'navigation',
        onSelect: () => navigate('/profile'),
      },
    ];

    const actions: PaletteItem[] = [
      {
        id: 'action-create-task',
        icon: <Icon name="Plus" size="md" />,
        title: 'Create new task',
        subtitle: onQuickCreateTask ? 'Quick-add a task to any project' : 'Open spaces to create a task',
        section: 'actions',
        onSelect: () => {
          if (onQuickCreateTask) {
            onQuickCreateTask();
          } else {
            navigate('/spaces');
          }
        },
      },
      {
        id: 'action-conclude-demo',
        icon: <Icon name="Calendar" size="md" />,
        title: 'Conclude demo',
        subtitle: 'Log time and comments for tasks demoed in a session',
        section: 'actions',
        onSelect: () => {
          onOpenChange(false);
          setConcludeDemoOpen(true);
        },
      },
    ];

    return [...nav, ...actions];
  }, [navigate, onOpenChange, onQuickCreateTask]);

  // ---------------------------------------------------------------------------
  // Debounce the search query
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  // ---------------------------------------------------------------------------
  // Global search
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (!debouncedQuery || debouncedQuery.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);

    tasksApi.globalSearch(debouncedQuery).then((result) => {
      if (cancelled) return;

      const items: PaletteItem[] = [];

      for (const t of result.tasks) {
        items.push({
          id: `task-${t.uuid}`,
          icon: <Icon name="FileText" size="md" />,
          title: t.title,
          subtitle: `${t.projectKey}-${t.taskNumber} · ${t.type} · ${t.overallStatus}`,
          section: 'tasks',
          onSelect: () => navigate(`/list/${t.projectUuid}?task=${t.uuid}`),
        });
      }

      for (const p of result.projects) {
        items.push({
          id: `project-${p.uuid}`,
          icon: <Icon name="Kanban" size="md" />,
          title: p.name,
          subtitle: p.key,
          section: 'projects',
          onSelect: () => navigate(`/list/${p.uuid}`),
        });
      }

      for (const c of result.comments ?? []) {
        items.push({
          id: `comment-${c.uuid}`,
          icon: <Icon name="MessageSquare" size="md" />,
          title: c.excerpt,
          subtitle: `${c.projectKey}-${c.taskNumber} · ${c.taskTitle}`,
          section: 'comments',
          onSelect: () => navigate(`/list/${c.projectUuid}?taskUuid=${c.taskUuid}`),
        });
      }

      setSearchResults(items);
      setSearching(false);
    }).catch(() => {
      if (!cancelled) {
        setSearchResults([]);
        setSearching(false);
      }
    });

    return () => { cancelled = true; };
  }, [debouncedQuery, navigate]);

  // ---------------------------------------------------------------------------
  // Build the flat list of visible items
  // ---------------------------------------------------------------------------

  const filteredStatic = useMemo(() => {
    if (!query.trim()) return staticItems;
    const lower = query.toLowerCase();
    return staticItems.filter(
      (item) =>
        item.title.toLowerCase().includes(lower) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(lower)),
    );
  }, [query, staticItems]);

  const allItems = useMemo(() => [...searchResults, ...filteredStatic], [searchResults, filteredStatic]);

  const sections = useMemo(() => {
    const grouped: { label: string; items: PaletteItem[] }[] = [];
    const taskItems = allItems.filter((i) => i.section === 'tasks');
    const projectItems = allItems.filter((i) => i.section === 'projects');
    const commentItems = allItems.filter((i) => i.section === 'comments');
    const navItems = allItems.filter((i) => i.section === 'navigation');
    const actionItems = allItems.filter((i) => i.section === 'actions');

    if (taskItems.length > 0) grouped.push({ label: 'Tasks', items: taskItems });
    if (projectItems.length > 0) grouped.push({ label: 'Projects', items: projectItems });
    if (commentItems.length > 0) grouped.push({ label: 'Comments', items: commentItems });
    if (navItems.length > 0) grouped.push({ label: 'Navigation', items: navItems });
    if (actionItems.length > 0) grouped.push({ label: 'Actions', items: actionItems });

    return grouped;
  }, [allItems]);

  // ---------------------------------------------------------------------------
  // Reset state when opening/closing
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (open) {
      previousFocus.current = document.activeElement;
      setQuery('');
      setDebouncedQuery('');
      setSearchResults([]);
      setActiveIndex(0);
      setSearching(false);
      requestAnimationFrame(() => inputRef.current?.focus());
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      if (previousFocus.current instanceof HTMLElement) {
        previousFocus.current.focus();
        previousFocus.current = null;
      }
    }
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  // ---------------------------------------------------------------------------
  // Keyboard navigation
  // ---------------------------------------------------------------------------

  const selectItem = useCallback(
    (item: PaletteItem) => {
      onOpenChange(false);
      item.onSelect();
    },
    [onOpenChange],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onOpenChange(false);
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1 >= allItems.length ? 0 : prev + 1));
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 < 0 ? allItems.length - 1 : prev - 1));
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        const item = allItems[activeIndex];
        if (item) selectItem(item);
        return;
      }
    },
    [allItems, activeIndex, onOpenChange, selectItem],
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [allItems.length]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onOpenChange(false);
      }
    }

    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [open, onOpenChange]);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  if (!open) {
    return (
      <ConcludeDemoDialog
        open={concludeDemoOpen}
        onOpenChange={setConcludeDemoOpen}
      />
    );
  }

  const activeItemId = allItems[activeIndex]?.id;

  let flatIndex = -1;

  return (
    <>
    <ConcludeDemoDialog open={concludeDemoOpen} onOpenChange={setConcludeDemoOpen} />
    <div
      className="fixed inset-0 z-toast flex items-start justify-center bg-black/50 backdrop-blur-sm pt-[5vh] sm:pt-[15vh]"
      onClick={() => onOpenChange(false)}
      role="presentation"
    >
      <div
        className="w-[95vw] sm:w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-2xl dark:bg-slate-800"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
      >
        {/* Search input */}
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 dark:border-slate-700">
          <Icon name="Search" size="md" className="shrink-0 text-slate-400 dark:text-slate-500" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search tasks, projects, or navigate..."
            className="h-12 w-full border-0 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
            role="combobox"
            aria-expanded="true"
            aria-controls={listboxId}
            aria-activedescendant={activeItemId ?? undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd className="hidden shrink-0 rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-2xs text-slate-400 sm:inline-block dark:border-slate-600 dark:bg-slate-700 dark:text-slate-500">
            ESC
          </kbd>
        </div>

        {/* Results list */}
        <div
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label="Command palette results"
          className="max-h-[50vh] sm:max-h-[360px] overflow-y-auto p-2"
        >
          {searching && searchResults.length === 0 && (
            <div className="flex items-center justify-center py-6 text-sm text-slate-400 dark:text-slate-500">
              Searching...
            </div>
          )}

          {!searching && debouncedQuery.length >= 2 && searchResults.length === 0 && filteredStatic.length === 0 && (
            <div className="flex items-center justify-center py-6 text-sm text-slate-400 dark:text-slate-500">
              No results for &ldquo;{debouncedQuery}&rdquo;
            </div>
          )}

          {sections.map((section) => (
            <div key={section.label} className="mb-1">
              <div className="px-2 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {section.label}
              </div>
              {section.items.map((item) => {
                flatIndex++;
                const isActive = flatIndex === activeIndex;
                const idx = flatIndex;
                return (
                  <button
                    key={item.id}
                    id={item.id}
                    role="option"
                    aria-selected={isActive}
                    data-index={idx}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                      isActive
                        ? 'bg-brand-500/10 text-brand-600 dark:bg-brand-400/10 dark:text-brand-400'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700/50'
                    }`}
                    onClick={() => selectItem(item)}
                    onMouseEnter={() => setActiveIndex(idx)}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                        isActive
                          ? 'bg-brand-500/20 text-brand-600 dark:bg-brand-400/20 dark:text-brand-400'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400'
                      }`}
                    >
                      {item.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{item.title}</div>
                      {item.subtitle && (
                        <div className="truncate text-xs text-slate-400 dark:text-slate-500">
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                    {isActive && (
                      <span className="ml-auto flex shrink-0 items-center gap-1 text-xs text-slate-400 dark:text-slate-500">
                        <Icon name="CornerDownLeft" size="xs" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2 dark:border-slate-700">
          <div className="flex items-center gap-3 text-xs text-slate-400 dark:text-slate-500">
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-2xs dark:border-slate-600 dark:bg-slate-700">
                &uarr;
              </kbd>
              <kbd className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-2xs dark:border-slate-600 dark:bg-slate-700">
                &darr;
              </kbd>
              navigate
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-2xs dark:border-slate-600 dark:bg-slate-700">
                &crarr;
              </kbd>
              select
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-2xs dark:border-slate-600 dark:bg-slate-700">
                esc
              </kbd>
              close
            </span>
          </div>
        </div>
      </div>
    </div>
    </>
  );
}

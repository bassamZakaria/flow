import { Suspense, useState, useEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '@/ui/atoms';
import { Sidebar } from './sidebar';
import { HealthBadge } from './health-badge';
import { MobileBottomNav } from './mobile-bottom-nav';
import { useTheme } from '@/core/hooks/use-theme';
import { useHotkey } from '@/core/hooks/use-hotkeys';
import { useAuth } from '@/core/hooks/use-auth';
import { ShortcutsDialog } from '@/ui/composites/shared/shortcuts-dialog';
import { CommandPalette } from '@/ui/composites/shared/command-palette';
import { CreateTaskDialog } from '@/ui/composites/task/create-task-dialog';
import { NotificationInbox } from '@/ui/composites/shared/notification-inbox';
import { HeaderTimer } from '@/ui/composites/shared/header-timer';
import { Avatar, PageSpinner } from '@/ui/primitives';
import { InstallPrompt } from '@/ui/composites/shared/install-prompt';
import { useMeMode } from '@/core/hooks/use-me-mode';

export function AppShell() {
  const { theme, toggle, highContrast, toggleHighContrast } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const [meMode, setMeMode] = useMeMode();
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showOverflow, setShowOverflow] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const userMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const userMenuPanelRef = useRef<HTMLDivElement>(null);
  const overflowRef = useRef<HTMLDivElement>(null);

  // Close drawer/menus on route change
  useEffect(() => {
    setDrawerOpen(false);
    setShowOverflow(false);
    setShowUserMenu(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!showUserMenu) return;
    function handleClick(e: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [showUserMenu]);

  useEffect(() => {
    if (!showOverflow) return;
    function handleClick(e: MouseEvent) {
      if (overflowRef.current && !overflowRef.current.contains(e.target as Node)) {
        setShowOverflow(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [showOverflow]);

  // User menu: keyboard nav + focus trap + focus restoration
  useEffect(() => {
    if (!showUserMenu) return;
    const panel = userMenuPanelRef.current;
    if (!panel) return;

    function getMenuItems() {
      return Array.from(
        panel!.querySelectorAll<HTMLElement>('[role="menuitem"]'),
      );
    }

    const items = getMenuItems();
    items[0]?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      const menuItems = getMenuItems();
      if (menuItems.length === 0) return;
      const currentIndex = menuItems.indexOf(document.activeElement as HTMLElement);

      if (e.key === 'Escape') {
        e.preventDefault();
        setShowUserMenu(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = currentIndex < 0 ? 0 : (currentIndex + 1) % menuItems.length;
        menuItems[next]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const next = currentIndex < 0 ? menuItems.length - 1 : (currentIndex - 1 + menuItems.length) % menuItems.length;
        menuItems[next]?.focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        menuItems[0]?.focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        menuItems[menuItems.length - 1]?.focus();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const next = e.shiftKey
          ? (currentIndex <= 0 ? menuItems.length - 1 : currentIndex - 1)
          : (currentIndex + 1) % menuItems.length;
        menuItems[next]?.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      userMenuTriggerRef.current?.focus();
    };
  }, [showUserMenu]);

  // Cmd+K / Ctrl+K to open command palette
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setShowCommandPalette(true);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useHotkey('?', () => setShowShortcuts(true), { description: 'Show keyboard shortcuts' });
  useHotkey('d', () => toggle(), { shift: true, description: 'Toggle dark/light mode' });
  useHotkey('g', () => navigate('/dashboard'), { shift: true, description: 'Go to Dashboard' });
  useHotkey('p', () => navigate('/spaces'), { shift: true, description: 'Go to Spaces' });
  useHotkey('t', () => navigate('/timesheets'), { shift: true, description: 'Go to Timesheets' });
  useHotkey('w', () => navigate('/workload'), { shift: true, description: 'Go to Workload' });
  useHotkey('s', () => navigate('/standup'), { shift: true, description: 'Go to Standup' });
  useHotkey('q', () => navigate('/squads'), { shift: true, description: 'Go to Squads' });
  useHotkey('i', () => navigate('/import'), { shift: true, description: 'Go to Import' });
  useHotkey('u', () => navigate('/profile'), { shift: true, description: 'Go to Profile' });

  useHotkey('f', () => {
    const input = document.querySelector<HTMLInputElement>('[data-search-input]');
    if (input) { input.focus(); input.select(); }
  }, { ctrl: true, description: 'Focus search input' });
  useHotkey('/', () => setShowCommandPalette(true), { description: 'Open command palette' });

  return (
    <div className="flex h-full bg-slate-50 dark:bg-slate-950">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-contextMenu focus:rounded-md focus:bg-brand focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <div className="hidden md:block">
        <Sidebar />
      </div>

      {/* Mobile drawer backdrop */}
      <div
        className={`fixed inset-0 z-dropdown bg-black/40 transition-opacity md:hidden ${
          drawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
      />
      {/* Mobile drawer. role="dialog" + aria-modal are only set when actually open
          (D-011) so AT users aren't told a hidden modal is blocking the page. */}
      <div
        className={`fixed inset-y-0 left-0 z-modal w-72 transform transition-transform duration-200 md:hidden ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        role={drawerOpen ? 'dialog' : undefined}
        aria-modal={drawerOpen ? true : undefined}
        aria-label={drawerOpen ? 'Navigation' : undefined}
        aria-hidden={drawerOpen ? undefined : true}
      >
        <Sidebar />
      </div>

      <div className="flex flex-1 flex-col overflow-hidden">
        <header
          className="flex min-h-[56px] shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3 md:h-14 md:min-h-0 md:px-6 dark:border-slate-800 dark:bg-slate-900"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
          role="banner"
        >
          <div className="flex min-w-0 items-center gap-2 md:gap-3">
            <button
              className="-ml-1 flex h-11 w-11 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 md:hidden dark:text-slate-400 dark:hover:bg-slate-800"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
            >
              <Icon name="Menu" size={22} />
            </button>
            <button
              onClick={() => setShowCommandPalette(true)}
              data-cy="search-button"
              className="group hidden items-center gap-2 rounded-md bg-slate-100 px-3 py-1.5 text-sm text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-700 sm:flex dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700/80 dark:hover:text-slate-200"
              aria-label="Search tasks, projects (Cmd+K)"
            >
              <Icon name="Search" size="sm" />
              <span>Search tasks, projects…</span>
              <kbd className="ml-8 rounded border border-slate-300 bg-white px-1.5 py-px font-mono text-2xs text-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-400">⌘K</kbd>
            </button>
            <button
              onClick={() => setShowCommandPalette(true)}
              className="flex h-11 w-11 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 sm:hidden dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Search"
            >
              <Icon name="Search" size={20} />
            </button>
          </div>
          <div className="flex items-center gap-1">
            {/* Me-mode stays in the bar — it's a frequent toggle while triaging. */}
            <button
              onClick={() => setMeMode(!meMode)}
              data-cy="me-mode-toggle"
              data-pressed={meMode}
              className={`hidden items-center gap-1 whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium transition-colors md:inline-flex ${
                meMode
                  ? 'bg-brand-500/10 text-brand-600 dark:text-brand-400'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
              }`}
              title={meMode ? 'Showing only your tasks — click to show all' : 'Show only my tasks'}
              aria-label={meMode ? 'Disable me mode' : 'Enable me mode'}
              aria-pressed={meMode}
            >
              <Icon name="UserCircle" size="sm" />
              Me
            </button>
            <HeaderTimer />
            <NotificationInbox />

            {/* Mobile overflow menu */}
            <div className="relative md:hidden" ref={overflowRef}>
              <button
                onClick={() => setShowOverflow((v) => !v)}
                className="flex h-11 w-11 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                aria-label="More options"
                aria-haspopup="menu"
                aria-expanded={showOverflow}
              >
                <Icon name="MoreVertical" size={20} />
              </button>
              {showOverflow && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-2 w-56 rounded-lg border border-slate-200 bg-white py-1 shadow-lg z-modal dark:border-slate-700 dark:bg-slate-800"
                >
                  <button
                    role="menuitem"
                    onClick={() => { setShowOverflow(false); toggle(); }}
                    className="flex w-full items-center gap-2 px-4 py-3 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700/50"
                  >
                    {theme === 'dark' ? <Icon name="Sun" size="md" /> : <Icon name="Moon" size="md" />}
                    {theme === 'dark' ? 'Light mode' : 'Dark mode'}
                  </button>
                  <button
                    role="menuitem"
                    onClick={() => { setShowOverflow(false); toggleHighContrast(); }}
                    className="flex w-full items-center gap-2 px-4 py-3 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700/50"
                  >
                    <Icon name="Contrast" size="md" />
                    {highContrast ? 'Disable high contrast' : 'High contrast'}
                  </button>
                  <button
                    role="menuitem"
                    onClick={() => { setShowOverflow(false); setShowShortcuts(true); }}
                    className="flex w-full items-center gap-2 px-4 py-3 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700/50"
                  >
                    <kbd className="font-mono text-xs">?</kbd>
                    Keyboard shortcuts
                  </button>
                </div>
              )}
            </div>

            <div className="relative" ref={userMenuRef}>
              <button
                ref={userMenuTriggerRef}
                onClick={() => setShowUserMenu((v) => !v)}
                data-cy="user-menu-button"
                className="flex h-11 w-11 items-center justify-center rounded-full ring-2 ring-transparent hover:ring-brand-400 transition-shadow focus:outline-none focus:ring-brand-400 md:h-auto md:w-auto"
                aria-label="User menu"
                aria-haspopup="menu"
                aria-expanded={showUserMenu}
              >
                {user ? (
                  <Avatar
                    name={`${user.firstName} ${user.lastName}`}
                    src={user.avatarUrl}
                    size="sm"
                  />
                ) : (
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    <Icon name="User" size="sm" />
                  </div>
                )}
              </button>
              {showUserMenu && (
                <div
                  ref={userMenuPanelRef}
                  role="menu"
                  aria-label="User menu"
                  className="absolute right-0 top-full mt-2 w-56 rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-800 z-modal"
                >
                  {user && (
                    <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-700">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {user.firstName} {user.lastName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {user.email}
                      </p>
                    </div>
                  )}
                  <button
                    role="menuitem"
                    onClick={() => {
                      setShowUserMenu(false);
                      navigate('/profile');
                    }}
                    className="flex w-full items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 focus:bg-slate-100 focus:outline-none dark:text-slate-300 dark:hover:bg-slate-700/50 dark:focus:bg-slate-700"
                  >
                    <Icon name="Settings" size="sm" />
                    Profile & Preferences
                  </button>
                  <div className="my-1 hidden border-t border-slate-100 md:block dark:border-slate-700" />
                  <button
                    role="menuitem"
                    onClick={() => { setShowUserMenu(false); toggle(); }}
                    className="hidden w-full items-center justify-between gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 focus:bg-slate-100 focus:outline-none md:flex dark:text-slate-300 dark:hover:bg-slate-700/50 dark:focus:bg-slate-700"
                  >
                    <span className="flex items-center gap-2">
                      {theme === 'dark' ? <Icon name="Sun" size="sm" /> : <Icon name="Moon" size="sm" />}
                      {theme === 'dark' ? 'Light mode' : 'Dark mode'}
                    </span>
                    <kbd className="rounded border border-slate-300 bg-white px-1 text-2xs text-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-400">⇧D</kbd>
                  </button>
                  <button
                    role="menuitem"
                    onClick={() => { setShowUserMenu(false); toggleHighContrast(); }}
                    aria-pressed={highContrast}
                    className="hidden w-full items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 focus:bg-slate-100 focus:outline-none md:flex dark:text-slate-300 dark:hover:bg-slate-700/50 dark:focus:bg-slate-700"
                  >
                    <Icon name="Contrast" size="sm" />
                    {highContrast ? 'Disable high contrast' : 'High contrast'}
                  </button>
                  <button
                    role="menuitem"
                    onClick={() => { setShowUserMenu(false); setShowShortcuts(true); }}
                    className="hidden w-full items-center justify-between gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 focus:bg-slate-100 focus:outline-none md:flex dark:text-slate-300 dark:hover:bg-slate-700/50 dark:focus:bg-slate-700"
                  >
                    <span className="flex items-center gap-2">
                      <kbd className="font-mono text-xs">?</kbd>
                      Keyboard shortcuts
                    </span>
                    <kbd className="rounded border border-slate-300 bg-white px-1 text-2xs text-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-400">?</kbd>
                  </button>
                  {user && (
                    <button
                      role="menuitem"
                      onClick={() => {
                        setShowUserMenu(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50 focus:bg-red-50 focus:outline-none dark:text-red-400 dark:hover:bg-red-900/20 dark:focus:bg-red-900/20"
                    >
                      <Icon name="LogOut" size="sm" />
                      Sign out
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="hidden md:block">
              <HealthBadge />
            </div>
          </div>
        </header>
        <main id="main-content" data-cy="main-content" className="flex-1 overflow-auto p-4 pb-20 md:p-6 md:pb-6" role="main" tabIndex={-1}>
          <Suspense fallback={<PageSpinner label="Loading..." />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <MobileBottomNav onSearch={() => setShowCommandPalette(true)} />

      <ShortcutsDialog open={showShortcuts} onOpenChange={setShowShortcuts} />
      <CommandPalette
        open={showCommandPalette}
        onOpenChange={setShowCommandPalette}
        onQuickCreateTask={() => setShowQuickCreate(true)}
      />
      <CreateTaskDialog open={showQuickCreate} onOpenChange={setShowQuickCreate} />
      <InstallPrompt />
    </div>
  );
}

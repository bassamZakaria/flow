import { Suspense, useState, useEffect, useRef } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { Contrast, LogOut, Menu, Moon, Search, Settings, Sun, User, X } from 'lucide-react';
import { Sidebar } from './sidebar';
import { HealthBadge } from './health-badge';
import { useTheme } from '@/core/hooks/use-theme';
import { useHotkey } from '@/core/hooks/use-hotkeys';
import { useAuth } from '@/core/hooks/use-auth';
import { useFeatureFlags } from '@/core/hooks/use-feature-flags';
import { ShortcutsDialog } from '@/ui/components/shared/shortcuts-dialog';
import { CommandPalette } from '@/ui/components/shared/command-palette';
import { NotificationInbox } from '@/ui/components/shared/notification-inbox';
import { HeaderTimer } from '@/ui/components/shared/header-timer';
import { Avatar } from '@/ui/components/shared/avatar';
import { PageSpinner } from '@/ui/components/shared/spinner';
import { InstallPrompt } from '@/ui/components/shared/install-prompt';

export function AppShell() {
  const { theme, toggle, highContrast, toggleHighContrast } = useTheme();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const flags = useFeatureFlags();
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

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

  // Global keyboard shortcuts — Navigation
  useHotkey('?', () => setShowShortcuts(true), { description: 'Show keyboard shortcuts' });
  useHotkey('d', () => toggle(), { shift: true, description: 'Toggle dark/light mode' });
  useHotkey('g', () => navigate('/dashboard'), { shift: true, description: 'Go to Dashboard' });
  useHotkey('p', () => navigate('/projects'), { shift: true, description: 'Go to Projects' });
  useHotkey('t', () => navigate('/timesheets'), { shift: true, description: 'Go to Timesheets' });
  useHotkey('w', () => navigate('/workload'), { shift: true, description: 'Go to Workload' });
  useHotkey('s', () => navigate('/standup'), { shift: true, description: 'Go to Standup' });
  useHotkey('q', () => navigate('/squads'), { shift: true, description: 'Go to Squads' });
  useHotkey('i', () => navigate('/import'), { shift: true, description: 'Go to Import' });
  useHotkey('u', () => navigate('/profile'), { shift: true, description: 'Go to Profile' });

  // Global — Actions
  useHotkey('f', () => {
    const input = document.querySelector<HTMLInputElement>('[data-search-input]');
    if (input) { input.focus(); input.select(); }
  }, { ctrl: true, description: 'Focus search input' });
  useHotkey('/', () => setShowCommandPalette(true), { description: 'Open command palette' });

  return (
    <div className="flex h-full bg-slate-50 dark:bg-slate-950">
      {/* Skip to content (keyboard/screen reader) */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[200] focus:rounded-md focus:bg-brand focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <div className="hidden md:block">
        <Sidebar />
      </div>

      {/* Mobile sidebar overlay */}
      {mobileNav && (
        <div className="fixed inset-0 z-40 flex md:hidden" role="presentation">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileNav(false)} />
          <div className="relative z-50 w-56">
            <Sidebar />
          </div>
          <button
            className="absolute right-4 top-4 z-50 rounded-md bg-slate-800 p-2.5 text-white"
            onClick={() => setMobileNav(false)}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>
      )}

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 md:px-6 dark:border-slate-700 dark:bg-slate-900" role="banner">
          <div className="flex items-center gap-3">
            <button
              className="rounded-md p-2.5 text-slate-500 hover:bg-slate-100 md:hidden dark:text-slate-400 dark:hover:bg-slate-800"
              onClick={() => setMobileNav(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">FlowPilot</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowCommandPalette(true)}
              className="rounded-md p-2.5 text-slate-500 hover:bg-slate-100 sm:hidden dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Search"
            >
              <Search size={18} />
            </button>
            <button
              onClick={() => setShowCommandPalette(true)}
              data-cy="search-button"
              className="hidden rounded-md border border-slate-200 px-3 py-1 text-xs text-slate-400 hover:bg-slate-100 sm:block dark:border-slate-600 dark:hover:bg-slate-800"
              aria-label="Search"
            >
              <kbd className="font-mono">⌘K</kbd> Search
            </button>
            <button
              onClick={() => setShowShortcuts(true)}
              className="hidden rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-400 hover:bg-slate-100 sm:block dark:border-slate-600 dark:hover:bg-slate-800"
              aria-label="Keyboard shortcuts"
            >
              <kbd className="font-mono">?</kbd> Shortcuts
            </button>
            <HeaderTimer />
            <NotificationInbox />
            <button
              onClick={toggle}
              data-cy="theme-toggle"
              className="rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              title={theme === 'dark' ? 'Switch to light mode (Shift+D)' : 'Switch to dark mode (Shift+D)'}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              onClick={toggleHighContrast}
              className={`rounded-md p-2 hover:bg-slate-100 dark:hover:bg-slate-800 ${highContrast ? 'text-brand-500' : 'text-slate-500 dark:text-slate-400'}`}
              title={highContrast ? 'Disable high contrast' : 'Enable high contrast'}
              aria-label={highContrast ? 'Disable high contrast' : 'Enable high contrast'}
              aria-pressed={highContrast}
            >
              <Contrast size={16} />
            </button>
            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => setShowUserMenu((v) => !v)}
                data-cy="user-menu-button"
                className="rounded-full ring-2 ring-transparent hover:ring-brand-400 transition-shadow"
                aria-label="User menu"
              >
                {flags.authEnabled && user ? (
                  <Avatar
                    name={`${user.firstName} ${user.lastName}`}
                    src={user.avatarUrl}
                    size="sm"
                  />
                ) : (
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    <User size={14} />
                  </div>
                )}
              </button>
              {showUserMenu && (
                <div className="absolute right-0 top-full mt-2 w-56 rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-800 z-50">
                  {flags.authEnabled && user && (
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
                    onClick={() => {
                      setShowUserMenu(false);
                      navigate('/profile');
                    }}
                    className="flex w-full items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700/50"
                  >
                    <Settings size={14} />
                    Profile & Preferences
                  </button>
                  {flags.authEnabled && user && (
                    <button
                      onClick={() => {
                        setShowUserMenu(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20"
                    >
                      <LogOut size={14} />
                      Sign out
                    </button>
                  )}
                </div>
              )}
            </div>
            <HealthBadge />
          </div>
        </header>
        <main id="main-content" data-cy="main-content" className="flex-1 overflow-auto p-4 md:p-6" role="main" tabIndex={-1}>
          <Suspense fallback={<PageSpinner label="Loading..." />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <ShortcutsDialog open={showShortcuts} onOpenChange={setShowShortcuts} />
      <CommandPalette open={showCommandPalette} onOpenChange={setShowCommandPalette} />
      <InstallPrompt />
    </div>
  );
}

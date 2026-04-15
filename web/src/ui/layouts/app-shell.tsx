import { useState, useEffect } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { Sidebar } from './sidebar';
import { HealthBadge } from './health-badge';
import { useTheme } from '@/core/hooks/use-theme';
import { useHotkey } from '@/core/hooks/use-hotkeys';
import { ShortcutsDialog } from '@/ui/components/shared/shortcuts-dialog';
import { CommandPalette } from '@/ui/components/shared/command-palette';
import { NotificationInbox } from '@/ui/components/shared/notification-inbox';

export function AppShell() {
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);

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

  // Global keyboard shortcuts
  useHotkey('?', () => setShowShortcuts(true), { description: 'Show keyboard shortcuts' });
  useHotkey('d', () => toggle(), { shift: true, description: 'Toggle dark/light mode' });
  useHotkey('g', () => navigate('/dashboard'), { shift: true, description: 'Go to Dashboard' });
  useHotkey('p', () => navigate('/projects'), { shift: true, description: 'Go to Projects' });
  useHotkey('t', () => navigate('/timesheets'), { shift: true, description: 'Go to Timesheets' });
  useHotkey('w', () => navigate('/workload'), { shift: true, description: 'Go to Workload' });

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
            className="absolute right-4 top-4 z-50 rounded-md bg-slate-800 p-2 text-white"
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
              className="rounded-md p-2 text-slate-500 hover:bg-slate-100 md:hidden dark:text-slate-400 dark:hover:bg-slate-800"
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
            <NotificationInbox />
            <button
              onClick={toggle}
              className="rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              title={theme === 'dark' ? 'Switch to light mode (Shift+D)' : 'Switch to dark mode (Shift+D)'}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <HealthBadge />
          </div>
        </header>
        <main id="main-content" className="flex-1 overflow-auto p-4 md:p-6" role="main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>

      <ShortcutsDialog open={showShortcuts} onOpenChange={setShowShortcuts} />
      <CommandPalette open={showCommandPalette} onOpenChange={setShowCommandPalette} />
    </div>
  );
}

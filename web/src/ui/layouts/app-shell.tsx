import { Outlet } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { Sidebar } from './sidebar';
import { HealthBadge } from './health-badge';
import { useTheme } from '@/core/hooks/use-theme';

export function AppShell() {
  const { theme, toggle } = useTheme();

  return (
    <div className="flex h-full bg-slate-50 dark:bg-slate-950">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-6 dark:border-slate-700 dark:bg-slate-900">
          <div className="text-sm font-medium text-slate-500 dark:text-slate-400">FlowPilot</div>
          <div className="flex items-center gap-3">
            <button
              onClick={toggle}
              className="rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <HealthBadge />
          </div>
        </header>
        <main className="flex-1 overflow-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

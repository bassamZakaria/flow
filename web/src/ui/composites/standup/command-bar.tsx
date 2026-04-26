import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/ui/atoms';
import { Button } from '@/ui/primitives/button';
import { DateField } from '@/ui/composites/shared/form-fields';
import { StandupViewMode } from '@/core/types/standup';
import { StandupViewSwitcher } from './view-switcher';

interface Props {
  date: string;
  onDateChange: (next: string) => void;
  onStepDay: (direction: -1 | 1) => void;
  view: StandupViewMode;
  onViewChange: (v: StandupViewMode) => void;
  onRegenerate: () => void;
  onCopy: () => void;
  onExport: () => void;
  onToggleHistory: () => void;
  historyOpen: boolean;
  regenerating: boolean;
  canExport: boolean;
}

export function StandupCommandBar({
  date,
  onDateChange,
  onStepDay,
  view,
  onViewChange,
  onRegenerate,
  onCopy,
  onExport,
  onToggleHistory,
  historyOpen,
  regenerating,
  canExport,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handle(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [menuOpen]);

  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
      {/* Date row */}
      <div className="flex items-center gap-1 px-3 py-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onStepDay(-1)}
          aria-label="Previous working day"
          className="h-9 px-2 md:h-7 md:px-1.5"
        >
          <Icon name="ChevronLeft" size="md" />
        </Button>
        <div className="min-w-0 flex-1 md:w-[160px] md:flex-none">
          <DateField
            value={date}
            onChange={(next) => onDateChange(next ?? '')}
            placeholder="Report date"
            ariaLabel="Report date"
          />
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onStepDay(1)}
          aria-label="Next working day"
          className="h-9 px-2 md:h-7 md:px-1.5"
        >
          <Icon name="ChevronRight" size="md" />
        </Button>

        {/* Desktop: actions inline */}
        <div className="ml-auto hidden flex-wrap items-center gap-1.5 md:flex">
          <Button variant="secondary" size="sm" onClick={onCopy} disabled={!canExport} aria-label="Copy for Slack">
            <Icon name="Copy" size={13} /> Copy
          </Button>
          <Button variant="secondary" size="sm" onClick={onExport} disabled={!canExport} aria-label="Export as markdown file">
            <Icon name="Download" size={13} /> Export
          </Button>
          <Button variant="ghost" size="sm" onClick={onToggleHistory} aria-label={historyOpen ? 'Hide history' : 'Show history'} aria-pressed={historyOpen}>
            <Icon name="History" size={13} /> History
          </Button>
          <Button variant="primary" size="sm" onClick={onRegenerate} disabled={regenerating} aria-label="Regenerate standup">
            <Icon name="RefreshCw" size={13} className={regenerating ? 'animate-spin' : ''} />
            {regenerating ? 'Regenerating…' : 'Regenerate'}
          </Button>
        </div>

        {/* Mobile: kebab */}
        <div className="relative ml-auto md:hidden" ref={menuRef}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="More actions"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="h-9 w-9 px-0"
          >
            <Icon name="MoreHorizontal" size="md" />
          </Button>
          {menuOpen && (
            <div role="menu" className="absolute right-0 top-full z-30 mt-1 w-52 rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-800">
              <button
                role="menuitem"
                onClick={() => { setMenuOpen(false); onCopy(); }}
                disabled={!canExport}
                className="flex w-full items-center gap-2 px-4 py-3 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-700/50"
              >
                <Icon name="Copy" size="sm" /> Copy for Slack
              </button>
              <button
                role="menuitem"
                onClick={() => { setMenuOpen(false); onExport(); }}
                disabled={!canExport}
                className="flex w-full items-center gap-2 px-4 py-3 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-700/50"
              >
                <Icon name="Download" size="sm" /> Export markdown
              </button>
              <button
                role="menuitem"
                onClick={() => { setMenuOpen(false); onToggleHistory(); }}
                className="flex w-full items-center gap-2 px-4 py-3 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700/50"
              >
                <Icon name="History" size="sm" /> {historyOpen ? 'Hide history' : 'Show history'}
              </button>
              <button
                role="menuitem"
                onClick={() => { setMenuOpen(false); onRegenerate(); }}
                disabled={regenerating}
                className="flex w-full items-center gap-2 px-4 py-3 text-sm font-medium text-brand-600 hover:bg-slate-50 disabled:opacity-50 dark:text-brand-400 dark:hover:bg-slate-700/50"
              >
                <Icon name="RefreshCw" size="sm" className={regenerating ? 'animate-spin' : ''} />
                {regenerating ? 'Regenerating…' : 'Regenerate'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* View switcher row — horizontally scrollable on mobile */}
      <div className="border-t border-slate-100 px-3 py-2 dark:border-slate-700/60">
        <div className="-mx-1 overflow-x-auto px-1">
          <StandupViewSwitcher value={view} onChange={onViewChange} />
        </div>
      </div>
    </div>
  );
}

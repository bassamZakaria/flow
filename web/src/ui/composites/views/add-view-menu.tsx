import { BarChart3, Calendar, List, Trello } from 'lucide-react';
import { Icon } from '@/ui/atoms';
import { useEffect, useRef, useState } from 'react';
import type { ViewType } from '@/core/types/view';
import { VIEW_TYPE_LABELS } from '@/core/types/view';
import { useFeatureFlags } from '@/core/hooks/use-feature-flags';

interface Props {
  onCreate: (viewType: ViewType) => void;
  disabled?: boolean;
}

const TYPES: { type: ViewType; icon: typeof List; flag?: 'ganttEnabled' }[] = [
  { type: 'board', icon: Trello },
  { type: 'list', icon: List },
  { type: 'gantt', icon: BarChart3, flag: 'ganttEnabled' },
  { type: 'calendar', icon: Calendar },
];

export function AddViewMenu({ onCreate, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const flags = useFeatureFlags();
  const visible = TYPES.filter(({ flag }) => !flag || flags[flag]);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={disabled}
        aria-label="Add view"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
      >
        <Icon name="Plus" size={14} />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 w-44 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-800">
          {visible.map(({ type, icon: Icon }) => (
            <button
              key={type}
              type="button"
              onClick={() => { setOpen(false); onCreate(type); }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700/60"
            >
              <Icon size={13} />
              <span>{VIEW_TYPE_LABELS[type]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

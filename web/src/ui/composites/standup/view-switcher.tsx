import clsx from 'clsx';
import { LucideIcon, Users, User, AlertTriangle, Activity, LineChart } from 'lucide-react';
import { StandupViewMode } from '@/core/types/standup';

const VIEWS: Array<{ id: StandupViewMode; label: string; icon: LucideIcon }> = [
  { id: 'team', label: 'Team', icon: Users },
  { id: 'focus', label: 'Focus', icon: User },
  { id: 'blockers', label: 'Blockers', icon: AlertTriangle },
  { id: 'timeline', label: 'Timeline', icon: Activity },
  { id: 'compare', label: 'Compare', icon: LineChart },
];

interface Props {
  value: StandupViewMode;
  onChange: (v: StandupViewMode) => void;
}

export function StandupViewSwitcher({ value, onChange }: Props) {
  return (
    <div
      role="tablist"
      aria-label="Standup view"
      className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-slate-200 bg-white p-0.5 shadow-sm dark:border-slate-700 dark:bg-slate-800"
    >
      {VIEWS.map((v) => {
        const Icon = v.icon;
        const active = value === v.id;
        return (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={`${v.label} view`}
            onClick={() => onChange(v.id)}
            className={clsx(
              'inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded px-2.5 text-xs font-medium transition-colors',
              active
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700',
            )}
          >
            <Icon size={13} className="shrink-0" />
            <span>{v.label}</span>
          </button>
        );
      })}
    </div>
  );
}

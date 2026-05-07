import { Menu, MenuItem, MenuSeparator } from '@/ui/primitives';
import { Icon, type IconName } from '@/ui/atoms';
import type { PrPriority } from '@/core/utils/pr-meta-store';

interface PrPriorityChipProps {
  value: PrPriority;
  onChange: (next: PrPriority) => void;
  size?: 'sm' | 'md';
}

interface PriorityStyle {
  label: string;
  icon: IconName;
  /** Tailwind classes for the rounded chip. Includes both light and dark variants. */
  chip: string;
  iconClass: string;
}

const STYLES: Record<PrPriority, PriorityStyle> = {
  urgent: {
    label: 'Urgent',
    icon: 'AlertTriangle',
    chip:
      'bg-rose-100 text-rose-700 hover:bg-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25',
    iconClass: 'text-rose-500 dark:text-rose-300',
  },
  high: {
    label: 'High',
    icon: 'ChevronsUp',
    chip:
      'bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25',
    iconClass: 'text-amber-500 dark:text-amber-300',
  },
  medium: {
    label: 'Medium',
    icon: 'Equal',
    chip:
      'bg-sky-100 text-sky-700 hover:bg-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25',
    iconClass: 'text-sky-500 dark:text-sky-300',
  },
  low: {
    label: 'Low',
    icon: 'ChevronsDown',
    chip:
      'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600',
    iconClass: 'text-slate-400 dark:text-slate-400',
  },
  none: {
    label: 'No priority',
    icon: 'Flag',
    chip:
      'border border-dashed border-slate-300 text-slate-500 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-400 dark:hover:bg-slate-700/40',
    iconClass: 'text-slate-400',
  },
};

const ORDER: PrPriority[] = ['urgent', 'high', 'medium', 'low', 'none'];

export function PrPriorityChip({ value, onChange, size = 'sm' }: PrPriorityChipProps) {
  const style = STYLES[value];
  const padding = size === 'md' ? 'px-2 py-1 text-xs' : 'px-1.5 py-0.5 text-[11px]';

  const trigger = (
    <button
      type="button"
      aria-label={`Priority: ${style.label}. Click to change.`}
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${padding} ${style.chip}`}
    >
      <Icon name={style.icon} size="xs" className={style.iconClass} />
      {value === 'none' ? 'Priority' : style.label}
    </button>
  );

  return (
    <Menu trigger={trigger} align="start" className="w-44">
      {ORDER.filter((p) => p !== 'none').map((p) => {
        const s = STYLES[p];
        return (
          <MenuItem key={p} icon={s.icon} onClick={() => onChange(p)}>
            <span className="flex items-center justify-between gap-2">
              <span>{s.label}</span>
              {value === p && <Icon name="Check" size="xs" className="text-brand-500" />}
            </span>
          </MenuItem>
        );
      })}
      {value !== 'none' && (
        <>
          <MenuSeparator />
          <MenuItem icon="X" onClick={() => onChange('none')}>
            Clear priority
          </MenuItem>
        </>
      )}
    </Menu>
  );
}

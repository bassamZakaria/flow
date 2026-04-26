import type { ReactNode } from 'react';
import { Icon } from '@/ui/atoms';
import { useEffect, useState } from 'react';
import { formatDate, formatDuration, humanizeStatus, parseDurationToMinutes } from '@/core/utils/formatters';
import type { TaskPriority } from '@/core/types/domain';
import { Select, Input } from '@/ui/primitives/input';

// -----------------------------------------------------------------------------
// Layout helpers — mirror the ClickUp-style label+value grid used on the task
// detail panel. Use a parent `grid-cols-[<label>px_1fr]` wrapper to align them.
// -----------------------------------------------------------------------------

export function FieldLabel({ icon, children, title }: { icon?: ReactNode; children: ReactNode; title?: string }) {
  return (
    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400" title={title}>
      {icon && <span className="text-slate-400 dark:text-slate-500">{icon}</span>}
      <span>{children}</span>
    </div>
  );
}

export function FieldRow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`flex min-w-0 items-center rounded-md px-2 py-1 text-xs transition-colors hover:bg-slate-100 dark:hover:bg-slate-700/60 ${className}`}
    >
      {children}
    </div>
  );
}

// -----------------------------------------------------------------------------
// DateField — shows the friendly `Apr 22` formatted date with a native date
// picker layered invisibly on top. Colour hooks for due-date urgency included.
// -----------------------------------------------------------------------------

interface DateFieldProps {
  value: string | null | undefined;
  onChange: (next: string | null) => void;
  placeholder?: string;
  valueClassName?: string;
  suffix?: ReactNode;
  ariaLabel?: string;
}

export function DateField({
  value,
  onChange,
  placeholder = 'Set date',
  valueClassName,
  suffix,
  ariaLabel,
}: DateFieldProps) {
  const iso = value ? new Date(value).toISOString().slice(0, 10) : '';
  return (
    <label className="relative flex min-w-0 flex-1 cursor-pointer items-center gap-2">
      <span
        className={`font-medium ${
          value ? (valueClassName ?? 'text-slate-700 dark:text-slate-200') : 'text-slate-400 dark:text-slate-500'
        }`}
      >
        {value ? formatDate(value) : placeholder}
      </span>
      {suffix}
      <input
        type="date"
        value={iso}
        onChange={(e) => onChange(e.target.value || null)}
        aria-label={ariaLabel ?? placeholder}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );
}

export function dueDateTextColor(dueDate: string | null | undefined): string {
  if (!dueDate) return 'text-slate-400';
  const due = new Date(dueDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (due.getTime() < today.getTime()) return 'text-red-600 dark:text-red-400';
  const soon = new Date(today);
  soon.setDate(soon.getDate() + 2);
  if (due.getTime() <= soon.getTime()) return 'text-amber-600 dark:text-amber-400';
  return 'text-slate-700 dark:text-slate-200';
}

export function dueDateIconColor(dueDate: string | null | undefined): string {
  if (!dueDate) return 'text-slate-400';
  const due = new Date(dueDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (due.getTime() < today.getTime()) return 'text-red-500';
  const soon = new Date(today);
  soon.setDate(soon.getDate() + 2);
  if (due.getTime() <= soon.getTime()) return 'text-amber-500';
  return 'text-slate-400';
}

// -----------------------------------------------------------------------------
// DurationInput — accepts ClickUp-style strings (`5h 30m`, `1d 2h`, `90`) and
// emits minutes via parseDurationToMinutes. Shows the formatted value when not
// focused, so round-tripping "feels" correct.
// -----------------------------------------------------------------------------

interface DurationInputProps {
  value: number | null | undefined;
  onChange: (next: number | null) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
  dataCy?: string;
}

export function DurationInput({
  value,
  onChange,
  placeholder = '5h 30m',
  className = '',
  ariaLabel,
  dataCy,
}: DurationInputProps) {
  const formatted = value ? formatDuration(value) : '';
  const [draft, setDraft] = useState(formatted);
  useEffect(() => {
    setDraft(value ? formatDuration(value) : '');
  }, [value]);

  function commit() {
    const trimmed = draft.trim();
    if (trimmed === '') {
      if (value) onChange(null);
      return;
    }
    const mins = parseDurationToMinutes(trimmed);
    if (mins === null) {
      // Reject invalid input — reset to prior value.
      setDraft(value ? formatDuration(value) : '');
      return;
    }
    if (mins !== value) onChange(mins);
  }

  return (
    <Input
      type="text"
      inputMode="text"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          (e.target as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          setDraft(value ? formatDuration(value) : '');
          (e.target as HTMLInputElement).blur();
        }
      }}
      placeholder={placeholder}
      aria-label={ariaLabel}
      title="Formats: 5m, 5h, 5h30m, 1d 2h (1d = 8h, 1w = 5d)"
      data-cy={dataCy}
      className={className}
    />
  );
}

// -----------------------------------------------------------------------------
// PriorityChip — flag icon + label with an invisible native select overlay.
// Keeps the visual style consistent with the task-detail header.
// -----------------------------------------------------------------------------

interface PriorityChipProps {
  value: TaskPriority;
  onChange: (next: TaskPriority) => void;
  size?: 'sm' | 'md';
  dataCy?: string;
}

export function priorityIconColor(priority: string): string {
  switch (priority) {
    case 'URGENT':
      return 'text-red-500';
    case 'HIGH':
      return 'text-orange-500';
    case 'MEDIUM':
      return 'text-blue-500';
    case 'LOW':
      return 'text-slate-400';
    default:
      return 'text-slate-300 dark:text-slate-600';
  }
}

export function PriorityChip({ value, onChange, size = 'sm', dataCy }: PriorityChipProps) {
  const iconSize = size === 'sm' ? 12 : 14;
  return (
    <label className="relative flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs transition-colors hover:bg-slate-100 dark:hover:bg-slate-700/60">
      <Icon name="Flag" size={iconSize} className={priorityIconColor(value)} />
      <span className="font-medium text-slate-700 dark:text-slate-200">
        {humanizeStatus(value)}
      </span>
      <Select
        data-cy={dataCy}
        value={value}
        onChange={(e) => onChange(e.target.value as TaskPriority)}
        aria-label="Priority"
        className="absolute inset-0 cursor-pointer border-0 bg-transparent opacity-0"
      >
        <option value="NONE">None</option>
        <option value="LOW">Low</option>
        <option value="MEDIUM">Medium</option>
        <option value="HIGH">High</option>
        <option value="URGENT">Urgent</option>
      </Select>
    </label>
  );
}

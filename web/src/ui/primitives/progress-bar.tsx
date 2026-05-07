import clsx from 'clsx';

type ProgressTone = 'success' | 'warning' | 'danger' | 'neutral';

interface ProgressBarProps {
  // 0-100. Clamped internally — callers don't have to pre-clamp.
  value: number;
  tone?: ProgressTone;
  // Accessible text description, e.g. "4h 30m of 8h day used".
  label?: string;
  className?: string;
  // Visual height: thin strip vs. chunky bar. Defaults to thin.
  size?: 'sm' | 'md';
}

const TRACK = 'bg-slate-100 dark:bg-slate-800';

const FILL: Record<ProgressTone, string> = {
  success: 'bg-emerald-500 dark:bg-emerald-400',
  warning: 'bg-amber-500 dark:bg-amber-400',
  danger: 'bg-red-500 dark:bg-red-400',
  neutral: 'bg-slate-500 dark:bg-slate-400',
};

const HEIGHT: Record<NonNullable<ProgressBarProps['size']>, string> = {
  sm: 'h-1.5',
  md: 'h-2.5',
};

export function ProgressBar({
  value,
  tone = 'success',
  label,
  className,
  size = 'sm',
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuetext={label ?? `${Math.round(clamped)}%`}
      aria-label={label}
      className={clsx('w-full overflow-hidden rounded-full', TRACK, HEIGHT[size], className)}
    >
      <div
        className={clsx('h-full rounded-full transition-[width]', FILL[tone])}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

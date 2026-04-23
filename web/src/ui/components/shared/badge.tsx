import clsx from 'clsx';
import { HTMLAttributes } from 'react';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: string;
  /** Render a coloured leading dot inferred from the tone's text colour. */
  dot?: boolean;
}

// Lightweight dot extractor — matches the "text-<name>-<shade>" token used
// in our tone strings and emits a saturated -500 filled circle of the same
// hue. -500 reads well against both light (-100) and dark (-900/20) fills.
function extractDotColor(tone: string | undefined): string {
  if (!tone) return 'bg-slate-400';
  const m = tone.match(/text-([a-z]+)-\d{3}/);
  if (!m) return 'bg-slate-400';
  return `bg-${m[1]}-500`;
}

export function Badge({ className, tone, dot, children, ...props }: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium leading-none ring-1 ring-inset',
        tone
          ? `${tone} ring-black/5 dark:ring-white/10`
          : 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-700/60 dark:text-slate-300 dark:ring-slate-600',
        className,
      )}
      {...props}
    >
      {dot && (
        <span
          className={clsx('h-1.5 w-1.5 shrink-0 rounded-full', extractDotColor(tone))}
          aria-hidden
        />
      )}
      <span className="truncate">{children}</span>
    </span>
  );
}

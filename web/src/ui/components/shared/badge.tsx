import clsx from 'clsx';
import { HTMLAttributes } from 'react';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: string;
}

export function Badge({ className, tone, children, ...props }: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium',
        tone ?? 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}

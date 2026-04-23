import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-10 text-center dark:border-slate-700 dark:bg-slate-800/40">
      {Icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-brand-100 to-brand-50 text-brand-500 ring-1 ring-inset ring-brand-200/60 dark:from-brand-500/20 dark:to-brand-500/5 dark:text-brand-300 dark:ring-brand-400/20">
          <Icon size={22} />
        </div>
      )}
      <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

interface InlineEmptyProps {
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
}

/** Compact empty state for dense section bodies — no card, just a centred icon-above-text block. */
export function InlineEmpty({ icon: Icon, children, className }: InlineEmptyProps) {
  return (
    <div className={`flex flex-col items-center gap-2 py-6 text-center ${className ?? ''}`}>
      {Icon && (
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 text-brand-500 ring-1 ring-inset ring-brand-100 dark:bg-brand-500/10 dark:text-brand-300 dark:ring-brand-400/20">
          <Icon size={14} />
        </div>
      )}
      <p className="text-xs text-slate-500 dark:text-slate-400">{children}</p>
    </div>
  );
}

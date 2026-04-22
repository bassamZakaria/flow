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
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-600 dark:bg-slate-800">
      {Icon && (
        <div className="mb-3 rounded-full bg-slate-100 p-3 text-slate-500 dark:bg-slate-700 dark:text-slate-400">
          <Icon size={24} />
        </div>
      )}
      <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
      {description && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

interface InlineEmptyProps {
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
}

/** Compact, flat empty state for use inside sections/panels (no dashed border card). */
export function InlineEmpty({ icon: Icon, children, className }: InlineEmptyProps) {
  return (
    <div className={`flex flex-col items-center gap-2 py-6 text-center ${className ?? ''}`}>
      {Icon && <Icon size={20} className="text-slate-300 dark:text-slate-600" />}
      <p className="text-xs text-slate-400 dark:text-slate-500">{children}</p>
    </div>
  );
}

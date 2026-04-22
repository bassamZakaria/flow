import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';
import { InlineEmpty } from '@/ui/components/shared/empty-state';

interface Props {
  icon: LucideIcon;
  title: string;
  count?: number | null;
  action?: ReactNode;
  /** When true, renders the inline empty placeholder instead of children. */
  isEmpty?: boolean;
  emptyLabel?: ReactNode;
  children?: ReactNode;
  dataCy?: string;
}

/**
 * Shared section chrome for the task detail panel. Standardises header
 * (icon + title + count + trailing action), empty state, and rhythm so
 * individual section components don't each roll their own.
 */
export function DetailSection({
  icon: Icon,
  title,
  count,
  action,
  isEmpty,
  emptyLabel,
  children,
  dataCy,
}: Props) {
  return (
    <section data-cy={dataCy}>
      <header className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
          <Icon size={15} className="shrink-0 text-slate-400 dark:text-slate-500" />
          <span className="truncate">{title}</span>
          {count != null && count > 0 && (
            <span className="shrink-0 text-xs font-normal text-slate-500 dark:text-slate-400">
              {count}
            </span>
          )}
        </h3>
        {action && <div className="shrink-0">{action}</div>}
      </header>

      {isEmpty ? (
        <InlineEmpty icon={Icon}>{emptyLabel}</InlineEmpty>
      ) : (
        children
      )}
    </section>
  );
}

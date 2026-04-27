import { ReactNode } from 'react';
import { Icon } from '@/ui/atoms';
import { Breadcrumbs, BreadcrumbItem } from '@/ui/composites/shared/breadcrumbs';
import { useFavorites } from '@/core/hooks/use-favorites';

interface Props {
  breadcrumbs: BreadcrumbItem[];
  /** Optional short descriptor rendered below the title in a muted tone. */
  subtitle?: ReactNode;
  /** Path + label used for the star toggle. Omit to hide the favorite control. */
  favorite?: { path: string; label: string };
  /** View switcher — always renders in the leftmost action slot. */
  viewSwitcher?: ReactNode;
  /** View-specific tool buttons (Columns, Density, Export, etc). Renders between the view switcher and the primary action. */
  tools?: ReactNode;
  /** The main page action (e.g. New task, Run scheduler). Always docks right-most with a divider before it. */
  primaryAction?: ReactNode;
  /** Free-form actions slot — use only when none of the specific slots apply. */
  actions?: ReactNode;
}

/**
 * Standard page header with fixed action-slot positions so switching between
 * views (Board → List → Calendar → Gantt) keeps the view switcher and primary
 * action button visually pinned to the same positions. View-specific tools
 * sit in the middle and can grow or shrink without pushing the New-task
 * button around.
 */
export function PageHeader({
  breadcrumbs,
  subtitle,
  favorite,
  viewSwitcher,
  tools,
  primaryAction,
  actions,
}: Props) {
  const { isFavorite, addFavorite, removeFavorite } = useFavorites();
  const fav = favorite ? isFavorite(favorite.path) : false;
  const title = breadcrumbs[breadcrumbs.length - 1]?.label ?? '';
  const trail = breadcrumbs.slice(0, -1);

  const hasSlotActions = viewSwitcher || tools || primaryAction;

  return (
    <div className="mb-4 border-b border-slate-200 pb-3 dark:border-slate-800">
      {trail.length > 0 && (
        <div className="mb-1">
          <Breadcrumbs items={breadcrumbs} />
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-xl font-semibold text-slate-900 dark:text-white">
              {title}
            </h1>
            {favorite && (
              <button
                onClick={() => (fav ? removeFavorite(favorite.path) : addFavorite(favorite.label, favorite.path))}
                className="shrink-0 rounded p-1 text-slate-400 transition-colors hover:text-amber-500 dark:hover:text-amber-400"
                aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
                title={fav ? 'Remove from favorites' : 'Add to favorites'}
              >
                <Icon name="Star" size="md" className={fav ? 'fill-amber-400 text-amber-400' : ''} />
              </button>
            )}
          </div>
          {subtitle && (
            <p className="truncate text-sm text-slate-500 dark:text-slate-400">
              {subtitle}
            </p>
          )}
        </div>
        {hasSlotActions ? (
          <div className="flex flex-wrap items-center gap-2">
            {viewSwitcher}
            {tools && (
              <div className="flex flex-wrap items-center gap-1">
                {tools}
              </div>
            )}
            {primaryAction && (
              <>
                {(viewSwitcher || tools) && (
                  <span className="mx-1 hidden h-6 w-px bg-slate-200 sm:block dark:bg-slate-700" aria-hidden />
                )}
                {primaryAction}
              </>
            )}
          </div>
        ) : (
          actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </div>
    </div>
  );
}

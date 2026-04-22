import { ReactNode } from 'react';
import { Star } from 'lucide-react';
import { Breadcrumbs, BreadcrumbItem } from '@/ui/components/shared/breadcrumbs';
import { useFavorites } from '@/core/hooks/use-favorites';

interface Props {
  breadcrumbs: BreadcrumbItem[];
  /** Path + label used for the star toggle. Omit to hide the favorite control. */
  favorite?: { path: string; label: string };
  /** Right-hand action cluster (view switcher, export, New task, etc). */
  actions?: ReactNode;
}

/**
 * Standard page header: a two-row block with breadcrumbs on top (small
 * grey trail) and the current page title below it in a larger weight,
 * flanked by a favorite star and the right-hand action cluster.
 * Matches ClickUp's view-header aesthetic.
 */
export function PageHeader({ breadcrumbs, favorite, actions }: Props) {
  const { isFavorite, addFavorite, removeFavorite } = useFavorites();
  const fav = favorite ? isFavorite(favorite.path) : false;
  const title = breadcrumbs[breadcrumbs.length - 1]?.label ?? '';
  const trail = breadcrumbs.slice(0, -1);

  return (
    <div className="mb-4 border-b border-slate-200 pb-3 dark:border-slate-800">
      {trail.length > 0 && (
        <div className="mb-1">
          <Breadcrumbs items={breadcrumbs} />
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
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
              <Star size={16} className={fav ? 'fill-amber-400 text-amber-400' : ''} />
            </button>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

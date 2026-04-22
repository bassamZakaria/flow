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
 * Standard page header: breadcrumbs + favorite star + right-hand actions.
 * Every project page used to inline this block with minor drift; now they
 * share a single row so spacing, wrap behavior, and the star visuals stay
 * consistent.
 */
export function PageHeader({ breadcrumbs, favorite, actions }: Props) {
  const { isFavorite, addFavorite, removeFavorite } = useFavorites();
  const fav = favorite ? isFavorite(favorite.path) : false;

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <Breadcrumbs items={breadcrumbs} />
        {favorite && (
          <button
            onClick={() => (fav ? removeFavorite(favorite.path) : addFavorite(favorite.label, favorite.path))}
            className="shrink-0 rounded p-1 text-slate-400 hover:text-amber-500 dark:hover:text-amber-400"
            aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Star size={16} className={fav ? 'fill-amber-400 text-amber-400' : ''} />
          </button>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

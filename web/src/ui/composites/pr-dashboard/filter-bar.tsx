import { Input, Chip, Switch } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';

interface FilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  repoFilter: string[];
  availableRepos: string[];
  onToggleRepo: (repo: string) => void;
  authorFilter: string;
  onAuthorChange: (value: string) => void;
  hideDrafts: boolean;
  onHideDraftsChange: (next: boolean) => void;
  draftCount: number;
  onClear: () => void;
  hasFilters: boolean;
}

export function FilterBar({
  search,
  onSearchChange,
  repoFilter,
  availableRepos,
  onToggleRepo,
  authorFilter,
  onAuthorChange,
  hideDrafts,
  onHideDraftsChange,
  draftCount,
  onClear,
  hasFilters,
}: FilterBarProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1">
          <Icon
            name="Search"
            size="sm"
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search title or branch…"
            aria-label="Search pull requests"
            className="pl-8"
          />
        </div>
        <div className="relative w-full sm:w-56">
          <Icon
            name="User"
            size="sm"
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <Input
            value={authorFilter}
            onChange={(e) => onAuthorChange(e.target.value)}
            placeholder="Filter by author"
            aria-label="Filter by author login"
            className="pl-8"
          />
        </div>
        <label className="inline-flex select-none items-center gap-2 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
          <Switch
            checked={hideDrafts}
            onChange={onHideDraftsChange}
            aria-label="Hide draft pull requests"
          />
          <span>
            Hide drafts
            {draftCount > 0 && (
              <span className="ml-1 text-slate-400 dark:text-slate-500">({draftCount})</span>
            )}
          </span>
        </label>
        {hasFilters && (
          <button
            type="button"
            onClick={onClear}
            className="text-xs font-medium text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
          >
            Clear filters
          </button>
        )}
      </div>
      {availableRepos.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 mr-1">Repos:</span>
          {availableRepos.map((repo) => {
            const active = repoFilter.length === 0 || repoFilter.includes(repo);
            return (
              <Chip
                key={repo}
                tone={active ? 'brand' : 'neutral'}
                selected={active}
                onClick={() => onToggleRepo(repo)}
              >
                {repo}
              </Chip>
            );
          })}
        </div>
      )}
    </div>
  );
}

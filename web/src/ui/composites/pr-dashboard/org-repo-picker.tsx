import { useEffect, useMemo, useState } from 'react';
import { Button, Checkbox, Input, Spinner } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import { OrgRepoSummary } from '@/core/types/github';

interface OrgRepoPickerProps {
  org: string;
  /** Fetches the org's repos — injected so this composite stays free of API imports. */
  loadRepos: (org: string) => Promise<OrgRepoSummary[]>;
  /** Repos already in the entries list — shown as disabled "already added". */
  existingRepos: Set<string>;
  onCancel: () => void;
  onConfirm: (selectedFullNames: string[]) => void;
}

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  const days = Math.round((Date.now() - then) / 86_400_000);
  if (days < 1) return 'today';
  if (days < 30) return `${days}d ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.round(months / 12);
  return `${years}y ago`;
}

export function OrgRepoPicker({ org, loadRepos, existingRepos, onCancel, onConfirm }: OrgRepoPickerProps) {
  const [repos, setRepos] = useState<OrgRepoSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    setRepos(null);
    setError(null);
    loadRepos(org)
      .then((list) => {
        if (cancelled) return;
        setRepos(list);
        const initial = new Set<string>();
        for (const r of list) {
          if (!r.archived && !r.disabled && !existingRepos.has(r.full_name)) {
            initial.add(r.full_name);
          }
        }
        setSelected(initial);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'Failed to load org repos';
        setError(message);
      });
    return () => {
      cancelled = true;
    };
  }, [org, loadRepos, existingRepos]);

  const filtered = useMemo(() => {
    if (!repos) return [];
    const term = search.trim().toLowerCase();
    if (!term) return repos;
    return repos.filter((r) => r.name.toLowerCase().includes(term));
  }, [repos, search]);

  const toggle = (fullName: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(fullName)) next.delete(fullName);
      else next.add(fullName);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const r of filtered) {
        if (!existingRepos.has(r.full_name)) next.add(r.full_name);
      }
      return next;
    });
  };

  const deselectAllVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const r of filtered) next.delete(r.full_name);
      return next;
    });
  };

  if (error) {
    return (
      <div className="space-y-3">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          <Icon name="ChevronLeft" size="sm" /> Back
        </button>
        <div className="rounded-md bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
          <div className="font-medium">Couldn't load repos for {org}</div>
          <div className="mt-1 text-xs opacity-80">{error}</div>
          <div className="mt-2 text-xs opacity-80">
            For private orgs you need a token with <code>read:org</code> + <code>repo</code> scopes.
          </div>
        </div>
      </div>
    );
  }

  if (!repos) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner size="md" label={`Loading repos in ${org}…`} />
      </div>
    );
  }

  const totalActive = repos.filter((r) => !r.archived && !r.disabled).length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          <Icon name="ChevronLeft" size="sm" /> Back
        </button>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          {selected.size} selected · {totalActive} active in {org}
        </div>
      </div>

      <div className="relative">
        <Icon
          name="Search"
          size="sm"
          className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
        />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${repos.length} repos in ${org}…`}
          aria-label="Search repos in this org"
          className="pl-8"
        />
      </div>

      <div className="flex items-center gap-3 text-xs">
        <button
          type="button"
          onClick={selectAllVisible}
          className="text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
        >
          Select all{search ? ' visible' : ''}
        </button>
        <button
          type="button"
          onClick={deselectAllVisible}
          className="text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
        >
          Deselect all{search ? ' visible' : ''}
        </button>
      </div>

      <div className="max-h-[60vh] overflow-y-auto rounded-md border border-slate-200 dark:border-slate-700">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {repos.length === 0 ? `No repos found in ${org}.` : 'No repos match your search.'}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-700">
            {filtered.map((repo) => {
              const alreadyAdded = existingRepos.has(repo.full_name);
              const isSelected = selected.has(repo.full_name);
              const dim = repo.archived || repo.disabled || alreadyAdded;
              return (
                <li key={repo.full_name}>
                  <label
                    className={
                      'flex items-start gap-3 px-3 py-2 transition ' +
                      (alreadyAdded
                        ? 'cursor-not-allowed bg-slate-50 dark:bg-slate-800/40'
                        : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/30')
                    }
                  >
                    <Checkbox
                      checked={alreadyAdded || isSelected}
                      disabled={alreadyAdded}
                      onChange={() => !alreadyAdded && toggle(repo.full_name)}
                      className="mt-0.5"
                      aria-label={`Include ${repo.full_name}`}
                    />
                    <div className={'min-w-0 flex-1 ' + (dim ? 'opacity-60' : '')}>
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {repo.name}
                        </span>
                        <Icon
                          name={repo.private ? 'Lock' : 'Globe'}
                          size="xs"
                          className="text-slate-400 dark:text-slate-500"
                        />
                        {repo.archived && (
                          <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                            Archived
                          </span>
                        )}
                        {repo.disabled && (
                          <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                            Disabled
                          </span>
                        )}
                        {alreadyAdded && (
                          <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                            Added
                          </span>
                        )}
                      </div>
                      {repo.description && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                          {repo.description}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
                        Pushed {relativeTime(repo.pushed_at)}
                      </p>
                    </div>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex items-center justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button
          onClick={() => onConfirm(Array.from(selected))}
          disabled={selected.size === 0}
        >
          Add {selected.size > 0 ? selected.size : ''} {selected.size === 1 ? 'repo' : 'repos'}
        </Button>
      </div>
    </div>
  );
}

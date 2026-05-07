import { useEffect, useMemo, useState } from 'react';
import { Avatar, Button, Dialog, EmptyState, Select } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import { useSetMemberGithubLogin } from '@/core/hooks/use-workspaces';
import type { CategorizedPr } from '@/core/types/github';
import type { User, WorkspaceMember } from '@/core/types/domain';
import { displayUserName } from '@/core/utils/display';

interface AuthorRow {
  login: string;
  prCount: number;
  sampleUrl: string;
  sampleTitle: string;
  avatarUrl: string | null;
  matched: User | null;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prs: CategorizedPr[];
  members: WorkspaceMember[];
  workspaceUuid: string;
  canEdit: boolean;
}

/**
 * Author-mapping admin dialog for the PR dashboard. Reads distinct authors
 * straight from the PR list the page already loaded — no extra fetch — so
 * the dialog mirrors exactly what the user is looking at. For each author
 * it shows the matched Flow member (if any) and lets an admin pick a
 * different member to bind the GitHub login to, or unlink it entirely.
 */
export function MapAuthorsDialog({
  open,
  onOpenChange,
  prs,
  members,
  workspaceUuid,
  canEdit,
}: Props) {
  const setLogin = useSetMemberGithubLogin();
  const [pendingByLogin, setPendingByLogin] = useState<Record<string, string | null>>({});
  const [filter, setFilter] = useState<'all' | 'unmapped' | 'mapped'>('all');
  const [search, setSearch] = useState('');

  // Lower-cased login → User. Built off members so the dialog reflects current truth.
  const memberByLogin = useMemo(() => {
    const map = new Map<string, User>();
    for (const m of members) {
      if (m.user.githubLogin) {
        map.set(m.user.githubLogin.toLowerCase(), m.user);
      }
    }
    return map;
  }, [members]);

  const sortedMembers = useMemo(
    () =>
      [...members].sort((a, b) =>
        displayUserName(a.user).localeCompare(displayUserName(b.user)),
      ),
    [members],
  );

  // Build distinct-author rows from the loaded PR data.
  const allRows = useMemo<AuthorRow[]>(() => {
    const acc = new Map<string, AuthorRow>();
    for (const item of prs) {
      const login = item.pr.user?.login;
      if (!login) continue;
      const key = login.toLowerCase();
      const existing = acc.get(key);
      if (existing) {
        existing.prCount += 1;
        // Keep the most recent PR as the sample (input order is updated_desc on the API).
        continue;
      }
      acc.set(key, {
        login: key,
        prCount: 1,
        sampleUrl: item.pr.html_url,
        sampleTitle: item.pr.title,
        avatarUrl: item.pr.user?.avatar_url ?? null,
        matched: memberByLogin.get(key) ?? null,
      });
    }
    return Array.from(acc.values()).sort((a, b) => {
      // Unmapped first, then alpha.
      if (!a.matched && b.matched) return -1;
      if (a.matched && !b.matched) return 1;
      return a.login.localeCompare(b.login);
    });
  }, [prs, memberByLogin]);

  const visibleRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return allRows.filter((row) => {
      if (filter === 'mapped' && !row.matched) return false;
      if (filter === 'unmapped' && row.matched) return false;
      if (term) {
        const haystack = `${row.login} ${row.matched ? displayUserName(row.matched) : ''}`.toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    });
  }, [allRows, filter, search]);

  // Reset pending edits whenever the dialog re-opens.
  useEffect(() => {
    if (open) setPendingByLogin({});
  }, [open]);

  const unmappedCount = allRows.filter((r) => !r.matched).length;

  const onPickMember = (login: string, value: string) => {
    setPendingByLogin((prev) => ({
      ...prev,
      [login]: value === '' ? null : value,
    }));
  };

  const onSave = (row: AuthorRow) => {
    const targetUuid = pendingByLogin[row.login];
    if (targetUuid === undefined) return;

    if (targetUuid === null) {
      // Clear: only meaningful if currently mapped — clears the matched user's githubLogin.
      if (!row.matched) return;
      setLogin.mutate(
        {
          workspaceUuid,
          userUuid: row.matched.uuid,
          githubLogin: null,
        },
        {
          onSuccess: () => {
            setPendingByLogin((prev) => {
              const { [row.login]: _drop, ...rest } = prev;
              return rest;
            });
          },
        },
      );
      return;
    }

    setLogin.mutate(
      {
        workspaceUuid,
        userUuid: targetUuid,
        githubLogin: row.login,
      },
      {
        onSuccess: () => {
          setPendingByLogin((prev) => {
            const { [row.login]: _drop, ...rest } = prev;
            return rest;
          });
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Map GitHub authors to members"
      size="lg"
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {allRows.length} author{allRows.length === 1 ? '' : 's'} on screen ·{' '}
            <span className={unmappedCount > 0 ? 'font-medium text-amber-600 dark:text-amber-400' : undefined}>
              {unmappedCount} unmapped
            </span>
          </span>
          <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Authors are pulled from the PRs currently loaded on this page. Pick the
          Flow member behind each GitHub login to link them — once linked, every
          PR by that author will show the member's avatar and name across Flow.
        </p>

        {!canEdit && (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:border-amber-800/50 dark:bg-amber-900/20 dark:text-amber-300">
            <Icon name="Lock" size={12} /> Read-only — you need workspace admin
            access to change member ↔ GitHub mappings.
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by login or member…"
            aria-label="Filter authors"
            className="h-8 flex-1 min-w-0 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-400 focus:outline-none dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
          />
          <div role="tablist" className="flex gap-1 rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
            {(
              [
                ['all', 'All'],
                ['unmapped', 'Unmapped'],
                ['mapped', 'Mapped'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={filter === key}
                onClick={() => setFilter(key)}
                className={`whitespace-nowrap rounded px-2 py-1 text-xs ${
                  filter === key
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {visibleRows.length === 0 ? (
          <EmptyState
            icon="Users"
            title={search || filter !== 'all' ? 'No authors match' : 'No authors on screen'}
            description={
              search || filter !== 'all'
                ? 'Try a different search or filter.'
                : 'Once the PR dashboard loads, every distinct author will appear here.'
            }
          />
        ) : (
          <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 dark:divide-slate-700 dark:border-slate-700">
            {visibleRows.map((row) => {
              const pendingValue = pendingByLogin[row.login];
              const dropdownValue =
                pendingValue !== undefined
                  ? pendingValue ?? ''
                  : row.matched?.uuid ?? '';
              const dirty = pendingValue !== undefined;

              return (
                <li
                  key={row.login}
                  className="flex flex-wrap items-center gap-3 px-3 py-2"
                >
                  <Avatar
                    src={row.matched?.avatarUrl ?? row.avatarUrl ?? undefined}
                    name={row.matched ? displayUserName(row.matched) : row.login}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm text-slate-900 dark:text-slate-100">
                        @{row.login}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        {row.prCount} PR{row.prCount === 1 ? '' : 's'}
                      </span>
                      {row.matched ? (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
                          <Icon name="Link" size={12} />
                          {displayUserName(row.matched)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
                          <Icon name="Unlink" size={12} /> Unmapped
                        </span>
                      )}
                    </div>
                    <a
                      href={row.sampleUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block truncate text-xs text-slate-500 hover:text-brand-600 hover:underline dark:text-slate-400 dark:hover:text-brand-300"
                    >
                      Latest: {row.sampleTitle}
                    </a>
                  </div>
                  <Select
                    value={dropdownValue}
                    onChange={(e) => onPickMember(row.login, e.target.value)}
                    disabled={!canEdit || setLogin.isPending}
                    className="h-8 w-44 text-xs shrink-0"
                    aria-label={`Pick member for @${row.login}`}
                  >
                    <option value="">— Unlink —</option>
                    {sortedMembers.map((m) => (
                      <option key={m.user.uuid} value={m.user.uuid}>
                        {displayUserName(m.user)}
                        {m.user.githubLogin && m.user.githubLogin.toLowerCase() !== row.login
                          ? ` (@${m.user.githubLogin})`
                          : ''}
                      </option>
                    ))}
                  </Select>
                  <Button
                    size="sm"
                    onClick={() => onSave(row)}
                    disabled={!canEdit || !dirty || setLogin.isPending}
                    className="whitespace-nowrap shrink-0"
                  >
                    <Icon name="Save" size={12} /> Save
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Dialog>
  );
}

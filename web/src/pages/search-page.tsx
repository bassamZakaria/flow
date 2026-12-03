import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Icon } from '@/ui/atoms';
import { tasksApi } from '@/core/api/endpoints/tasks.api';
import { useDebounce } from '@/core/hooks/use-debounce';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { Input, SkeletonSearchResults } from '@/ui/primitives';
import { PageHeader } from '@/ui/layouts/page-header';
import { TaskTypeIcon } from '@/ui/composites/shared/task-type-icon';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const initial = params.get('q') ?? '';
  const [q, setQ] = useState(initial);
  const debounced = useDebounce(q, 250);
  const workspaceUuid = useCurrentWorkspace().workspace?.uuid;

  useEffect(() => {
    if (debounced && debounced !== params.get('q')) {
      setParams({ q: debounced }, { replace: true });
    }
    if (!debounced && params.get('q')) {
      setParams({}, { replace: true });
    }
  }, [debounced, params, setParams]);

  const { data, isFetching } = useQuery({
    queryKey: ['search', workspaceUuid, debounced],
    queryFn: () => tasksApi.globalSearch(workspaceUuid!, debounced),
    enabled: !!workspaceUuid && debounced.trim().length >= 2,
  });

  const results = data ?? { tasks: [], projects: [], comments: [] };
  const total = results.tasks.length + results.projects.length + results.comments.length;

  return (
    <div className="flex h-full flex-col space-y-4">
      <PageHeader breadcrumbs={[{ label: 'Search' }]} />

      <div className="relative">
        <Icon name="Search" size="sm" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
        <Input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search tasks, projects, and comments…"
          className="pl-9 h-10 text-sm"
        />
      </div>

      {debounced.trim().length < 2 ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-400 dark:text-slate-500">Type at least 2 characters to search.</p>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/everything?assignee=me&status=open"
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700/50"
            >
              My open tasks
            </Link>
            <Link
              to="/inbox?tab=mentions"
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700/50"
            >
              Mentioned me
            </Link>
            <Link
              to="/everything?dueWithin=7"
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700/50"
            >
              Due this week
            </Link>
          </div>
        </div>
      ) : isFetching && total === 0 ? (
        <SkeletonSearchResults />
      ) : total === 0 && !isFetching ? (
        <p className="text-sm text-slate-400 dark:text-slate-500">No matches for "{debounced}".</p>
      ) : (
        <div className="space-y-6">
          {results.tasks.length > 0 && (
            <section>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Tasks ({results.tasks.length})</h2>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {results.tasks.map((t) => (
                  <li key={t.uuid}>
                    <Link
                      to={`/list/${t.projectUuid}?task=${t.uuid}`}
                      className="flex items-center gap-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <TaskTypeIcon type={t.type} size={13} />
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-px font-mono text-tiny text-slate-500 dark:bg-slate-700/60 dark:text-slate-400">
                        {t.projectKey}-{t.taskNumber}
                      </span>
                      <span className="truncate text-sm text-slate-900 dark:text-slate-100">{t.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {results.projects.length > 0 && (
            <section>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Projects ({results.projects.length})</h2>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {results.projects.map((p) => (
                  <li key={p.uuid}>
                    <Link
                      to={`/list/${p.uuid}`}
                      className="flex items-center gap-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <Icon name="FolderOpen" size={13} className="text-slate-400 dark:text-slate-500" />
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-px font-mono text-tiny text-slate-500 dark:bg-slate-700/60 dark:text-slate-400">
                        {p.key}
                      </span>
                      <span className="truncate text-sm text-slate-900 dark:text-slate-100">{p.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {results.comments.length > 0 && (
            <section>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Comments ({results.comments.length})</h2>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {results.comments.map((c) => (
                  <li key={c.uuid}>
                    <Link
                      to={`/list/${c.projectUuid}?task=${c.taskUuid}`}
                      className="block py-2 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <div className="flex items-center gap-2">
                        <Icon name="MessageSquare" size={13} className="shrink-0 text-amber-500" />
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-px font-mono text-tiny text-slate-500 dark:bg-slate-700/60 dark:text-slate-400">
                          {c.projectKey}-{c.taskNumber}
                        </span>
                        <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-200">{c.taskTitle}</span>
                      </div>
                      <p className="ml-5 mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{c.excerpt}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

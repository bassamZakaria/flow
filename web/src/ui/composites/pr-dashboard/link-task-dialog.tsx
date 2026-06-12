import { useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  Input,
  Spinner,
} from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import { useAddPullRequest } from '@/core/hooks/use-pull-requests';
import { useToast } from '@/core/toast/toast-context';
import { CreateTaskDialog } from '@/ui/composites/task/create-task-dialog';
import type { CategorizedPr } from '@/core/types/github';

interface LinkTaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** PR being linked. Used both to send `prUrl` to the link API and to
   *  prefill the title/description when the user falls back to creating
   *  a brand new task. */
  pr: CategorizedPr | null;
  /** Searches tasks for the given query — injected so this composite stays
   *  free of API imports. */
  searchTasks: (query: string) => Promise<SearchResultRow[]>;
}

export interface SearchResultRow {
  uuid: string;
  title: string;
  taskNumber: number;
  projectKey: string;
  projectUuid: string;
  type: string;
  overallStatus: string;
  priority: string;
}

const DEBOUNCE_MS = 250;

export function LinkTaskDialog({ open, onOpenChange, pr, searchTasks }: LinkTaskDialogProps) {
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [results, setResults] = useState<SearchResultRow[]>([]);
  const [searching, setSearching] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const addPr = useAddPullRequest();
  const { error: toastError } = useToast();

  // Reset state when the dialog re-opens for a different PR.
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setDebounced('');
    setResults([]);
    setCreateOpen(false);
  }, [open, pr?.repo, pr?.pr.number]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    if (!debounced || debounced.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    searchTasks(debounced)
      .then((rows) => {
        if (cancelled) return;
        setResults(rows);
      })
      .catch(() => {
        if (cancelled) return;
        setResults([]);
      })
      .finally(() => {
        if (cancelled) return;
        setSearching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debounced, searchTasks]);

  const prefill = useMemo(() => {
    if (!pr) return { title: '', description: '' };
    return {
      title: pr.pr.title,
      description: `Tracking PR ${pr.pr.html_url}`,
    };
  }, [pr]);

  async function linkExisting(taskUuid: string) {
    if (!pr) return;
    try {
      await addPr.mutateAsync({ taskUuid, url: pr.pr.html_url });
      onOpenChange(false);
    } catch (err) {
      toastError((err as Error).message);
    }
  }

  async function attachToNewlyCreated(task: { uuid: string }) {
    if (!pr) return;
    await addPr.mutateAsync({ taskUuid: task.uuid, url: pr.pr.html_url });
    onOpenChange(false);
  }

  if (!pr) return null;

  return (
    <>
      <Dialog
        open={open && !createOpen}
        onOpenChange={onOpenChange}
        size="md"
        title={
          <span className="flex items-center gap-2">
            <Icon name="Link2" size="sm" />
            Link task to PR
          </span>
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              variant="secondary"
              onClick={() => setCreateOpen(true)}
            >
              <Icon name="Plus" size="sm" /> Create new task
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/40">
            <div className="font-medium text-slate-700 dark:text-slate-200">{pr.pr.title}</div>
            <div className="mt-1 text-slate-500 dark:text-slate-400">
              {pr.repo} #{pr.pr.number}
            </div>
          </div>

          <div>
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tasks by title or key (e.g. ABC-123)…"
            />
          </div>

          <div className="min-h-[8rem]">
            {searching && (
              <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
                <Spinner size="sm" /> Searching…
              </div>
            )}

            {!searching && debounced.length >= 2 && results.length === 0 && (
              <EmptyState
                icon="Search"
                title="No matching tasks"
                description="Try a different keyword, or create a new task."
              />
            )}

            {!searching && debounced.length < 2 && (
              <p className="py-4 text-center text-xs text-slate-500">
                Type at least 2 characters to search.
              </p>
            )}

            {!searching && results.length > 0 && (
              <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 dark:divide-slate-700 dark:border-slate-700">
                {results.map((t) => (
                  <li key={t.uuid}>
                    <button
                      type="button"
                      onClick={() => linkExisting(t.uuid)}
                      disabled={addPr.isPending}
                      className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50 disabled:opacity-50 dark:hover:bg-slate-700/40"
                    >
                      <Badge tone="bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                        {t.projectKey}-{t.taskNumber}
                      </Badge>
                      <span className="flex-1 truncate">{t.title}</span>
                      <span className="shrink-0 text-xs uppercase text-slate-400">
                        {t.overallStatus}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Dialog>

      <CreateTaskDialog
        open={createOpen}
        onOpenChange={(o) => {
          setCreateOpen(o);
          if (!o) onOpenChange(false);
        }}
        initialTitle={prefill.title}
        initialDescription={prefill.description}
        onCreated={attachToNewlyCreated}
      />
    </>
  );
}

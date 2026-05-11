import { useState } from 'react';
import clsx from 'clsx';
import { Button, Dialog, EmptyState, Input, Skeleton } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import type { Task } from '@/core/types/domain';

export interface DropPrChooserDialogProps {
  open: boolean;
  onClose: () => void;
  prTitle: string;
  prNumber: number;
  prUrl: string;
  /** Called when the user picks an existing task. The handler links the PR + adds it to today. */
  onLinkExisting: (task: Task) => Promise<void> | void;
  /** Called when the user wants to create a new task for this PR. */
  onCreateNew: () => void;

  // Existing-task picker state — driven by the page via useTasksForWorkspace.
  tasks: Task[];
  loading: boolean;
  query: string;
  onQueryChange: (next: string) => void;

  pending: boolean;
  errorMessage?: string | null;
}

export function DropPrChooserDialog({
  open,
  onClose,
  prTitle,
  prNumber,
  prUrl,
  onLinkExisting,
  onCreateNew,
  tasks,
  loading,
  query,
  onQueryChange,
  pending,
  errorMessage,
}: DropPrChooserDialogProps) {
  const [tab, setTab] = useState<'existing' | 'new'>('existing');

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={`Add PR #${prNumber} to Focus`}
      size="md"
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          <span className="block truncate font-medium">{prTitle}</span>
          <a
            href={prUrl}
            target="_blank"
            rel="noreferrer"
            className="block truncate text-xs text-brand-600 hover:underline dark:text-brand-400"
          >
            {prUrl}
          </a>
        </p>

        <div role="tablist" className="flex gap-1 border-b border-slate-200 dark:border-slate-700">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'existing'}
            onClick={() => setTab('existing')}
            className={clsx(
              'px-3 py-1.5 text-sm transition-colors',
              tab === 'existing'
                ? 'border-b-2 border-brand-500 font-medium text-slate-800 dark:text-slate-100'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200',
            )}
          >
            Link to existing task
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'new'}
            onClick={() => setTab('new')}
            className={clsx(
              'px-3 py-1.5 text-sm transition-colors',
              tab === 'new'
                ? 'border-b-2 border-brand-500 font-medium text-slate-800 dark:text-slate-100'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200',
            )}
          >
            Create new task
          </button>
        </div>

        {tab === 'existing' ? (
          <div className="flex flex-col gap-2">
            <Input
              aria-label="Search tasks to link"
              placeholder="Search any task in this workspace…"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              autoFocus
            />
            {loading ? (
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
              </div>
            ) : tasks.length === 0 ? (
              <EmptyState
                icon="ListTodo"
                title="No matches"
                description={query.trim() ? 'Try different keywords.' : 'Type a few characters to search.'}
              />
            ) : (
              <ul className="flex max-h-[40vh] flex-col gap-1 overflow-y-auto">
                {tasks.slice(0, 50).map((t) => (
                  <li
                    key={t.uuid}
                    className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="shrink-0 whitespace-nowrap"
                      disabled={pending}
                      onClick={() => onLinkExisting(t)}
                      aria-label={`Link PR #${prNumber} to ${t.title} and add to today`}
                    >
                      <Icon name="Link" size="sm" />
                      Link & add
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3 pt-1">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              We'll open the standard task creator with the PR title prefilled. All required fields stay
              required — every step of the lifecycle plan needs an assignee and an estimate.
            </p>
            <Button
              onClick={onCreateNew}
              disabled={pending}
              variant="primary"
              className="self-start whitespace-nowrap"
            >
              <Icon name="Plus" size="sm" />
              Open task creator
            </Button>
          </div>
        )}

        {errorMessage && (
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {errorMessage}
          </p>
        )}
      </div>
    </Dialog>
  );
}

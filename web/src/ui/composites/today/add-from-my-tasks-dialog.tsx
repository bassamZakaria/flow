import { useMemo } from 'react';
import { Icon } from '@/ui/atoms';
import { Button, Dialog, EmptyState, Input, Skeleton } from '@/ui/primitives';
import type { Task } from '@/core/types/domain';

interface AddTaskDialogProps {
  open: boolean;
  onClose: () => void;
  /** Workspace tasks already filtered server-side by the page's `q` query. */
  tasks: Task[];
  loading: boolean;
  alreadyOnPlan: Set<string>;
  query: string;
  onQueryChange: (next: string) => void;
  onAdd: (task: Task) => void;
}

/**
 * Picker dialog opened from /today's "Add a task" action. Searches across
 * every task in the current workspace (server-side via the `q` param), not
 * only the requester's assigned tasks. Excludes tasks already on the plan.
 */
export function AddFromMyTasksDialog({
  open,
  onClose,
  tasks,
  loading,
  alreadyOnPlan,
  query,
  onQueryChange,
  onAdd,
}: AddTaskDialogProps) {
  const candidates = useMemo(() => {
    return tasks.filter((t) => !alreadyOnPlan.has(t.uuid)).slice(0, 100);
  }, [tasks, alreadyOnPlan]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title="Add a task to today" size="md">
      <div className="flex flex-col gap-3">
        <Input
          aria-label="Search tasks across the workspace"
          placeholder="Search any task in this workspace…"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          autoFocus
        />
        {loading ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : candidates.length === 0 ? (
          <EmptyState
            icon="ListTodo"
            title="No matches"
            description={
              query.trim()
                ? 'Try different keywords, or pick a recent task by clearing the search.'
                : "No tasks left to add — you've already pulled the recent ones onto today."
            }
          />
        ) : (
          <ul className="flex max-h-[50vh] flex-col gap-1 overflow-y-auto">
            {candidates.map((t) => (
              <li
                key={t.uuid}
                className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  className="shrink-0"
                  onClick={() => onAdd(t)}
                  aria-label={`Add ${t.title} to today`}
                >
                  <Icon name="Plus" size="sm" aria-hidden />
                  Add
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}

import { useMemo, useState } from 'react';
import { Icon } from '@/ui/atoms';
import { Button, Dialog, EmptyState, Input, Skeleton } from '@/ui/primitives';
import type { Task } from '@/core/types/domain';

interface AddFromMyTasksDialogProps {
  open: boolean;
  onClose: () => void;
  tasks: Task[];
  loading: boolean;
  alreadyOnPlan: Set<string>;
  onAdd: (task: Task) => void;
}

/**
 * Picker dialog opened from /today's "Add from My Tasks" empty-state /
 * primary action. Filters my-assigned tasks not yet on the plan, with a
 * search input and a single-click add button per row.
 */
export function AddFromMyTasksDialog({
  open,
  onClose,
  tasks,
  loading,
  alreadyOnPlan,
  onAdd,
}: AddFromMyTasksDialogProps) {
  const [query, setQuery] = useState('');

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks
      .filter((t) => !alreadyOnPlan.has(t.uuid))
      .filter((t) => (q ? t.title.toLowerCase().includes(q) : true))
      .slice(0, 100);
  }, [tasks, alreadyOnPlan, query]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title="Add to today" size="md">
      <div className="flex flex-col gap-3">
        <Input
          aria-label="Search tasks"
          placeholder="Search your tasks…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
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
            title="No tasks to add"
            description="Either you've added them all, or your search didn't match."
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

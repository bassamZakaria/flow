import { Calendar } from 'lucide-react';
import { Skeleton, EmptyState } from '@/ui/primitives';
import type { DemoSessionSummary } from '@/core/types/domain';

interface Props {
  isLoading: boolean;
  items: DemoSessionSummary[];
  onSelect: (uuid: string) => void;
}

export function DemoSessionHistoryList({ isLoading, items, onSelect }: Props) {
  if (isLoading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={Calendar}
        title="No demos yet"
        description="When you conclude a demo, it'll show up here."
      />
    );
  }

  return (
    <ul className="space-y-2">
      {items.map((s) => (
        <li
          key={s.uuid}
          className="rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <button
            type="button"
            className="flex w-full flex-wrap items-center gap-2 p-3 text-left"
            onClick={() => onSelect(s.uuid)}
          >
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">
              {s.title}
            </span>
            <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
              {new Date(s.heldAt).toLocaleDateString()}
            </span>
            <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
              {s.taskCount} {s.taskCount === 1 ? 'task' : 'tasks'} · {s.totalDurationMinutes}m
            </span>
            <span className="shrink-0 truncate text-xs text-slate-500 dark:text-slate-400">
              {s.projectName}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '@/ui/atoms';
import { useAuth } from '@/core/hooks/use-auth';
import { useRunningTimer, useStartTimer, useStopTimer } from '@/core/hooks/use-timer';
import { tasksApi } from '@/core/api/endpoints/tasks.api';
import { useDebounce } from '@/core/hooks/use-debounce';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';

function elapsedLabel(startIso: string): string {
  const start = new Date(startIso).getTime();
  const diff = Math.max(0, Date.now() - start);
  const totalSec = Math.floor(diff / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function HeaderTimer() {
  const { user } = useAuth();
  const userUuid = user?.uuid;
  const { data: running } = useRunningTimer(userUuid);
  const stopTimer = useStopTimer();

  const [tick, setTick] = useState(0);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (!popoverOpen) return;
    function onClick(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [popoverOpen]);

  if (running) {
    return (
      <div className="flex items-center gap-1 rounded-md border border-red-200 bg-red-50 pl-2.5 pr-1 py-1 dark:border-red-900/50 dark:bg-red-950/30">
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
        </span>
        <Link
          to="/timesheets"
          className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300"
          title={running.task ? `Timing: ${running.task.title}` : 'Timer running'}
          aria-label={`Timer running for ${running.task?.title ?? 'task'}`}
        >
          <span className="font-mono font-semibold tabular-nums">
            {elapsedLabel(running.startTime)}
          </span>
          <span className="hidden max-w-[140px] truncate text-red-600 dark:text-red-400 md:inline">
            {running.task?.title ?? 'Task'}
          </span>
        </Link>
        <button
          onClick={() => stopTimer.mutate(running.uuid)}
          disabled={stopTimer.isPending}
          className="ml-1 rounded p-1 text-red-600 hover:bg-red-100 dark:text-red-400 dark:hover:bg-red-900/40"
          title="Stop timer"
          aria-label="Stop timer"
        >
          <Icon name="Square" size={12} className="fill-current" />
        </button>
        <span className="sr-only">{tick}</span>
      </div>
    );
  }

  return (
    <div className="relative" ref={popoverRef}>
      <button
        onClick={() => setPopoverOpen((v) => !v)}
        disabled={!userUuid}
        data-cy="header-timer-button"
        className="flex items-center gap-1.5 rounded-md p-2 text-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent dark:text-slate-400 dark:hover:bg-slate-800 dark:disabled:text-slate-600 dark:disabled:hover:bg-transparent"
        title={userUuid ? 'Track time' : 'Sign in to track time'}
        aria-label={userUuid ? 'Track time' : 'Sign in to track time'}
      >
        <Icon name="Clock" size="md" />
      </button>
      {popoverOpen && userUuid && (
        <StartTimerPopover onClose={() => setPopoverOpen(false)} userUuid={userUuid} />
      )}
    </div>
  );
}

function StartTimerPopover({
  onClose,
  userUuid,
}: {
  onClose: () => void;
  userUuid: string | undefined;
}) {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 200);
  const workspaceUuid = useCurrentWorkspace().workspace?.uuid;
  const startTimer = useStartTimer();
  const navigate = useNavigate();

  const { data, isFetching } = useQuery({
    queryKey: ['header-timer-search', workspaceUuid, debouncedQuery],
    queryFn: () => tasksApi.globalSearch(workspaceUuid!, debouncedQuery),
    enabled: !!workspaceUuid && debouncedQuery.trim().length > 0,
  });

  const tasks = data?.tasks ?? [];

  const handleStart = (taskUuid: string) => {
    if (!userUuid) return;
    startTimer.mutate(
      { taskUuid, userUuid },
      { onSuccess: () => onClose() },
    );
  };

  return (
    <div className="absolute right-0 top-full z-modal mt-2 w-80 rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
      <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 dark:border-slate-700">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <Icon name="Clock" size={12} /> Start timer
        </div>
        <button
          onClick={onClose}
          className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:text-slate-500"
          aria-label="Close"
        >
          <Icon name="X" size="sm" />
        </button>
      </div>
      <div className="p-3">
        <div className="relative">
          <Icon name="Search" size="sm" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tasks…"
            className="h-9 w-full rounded-md border border-slate-200 bg-white pl-8 pr-3 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            aria-label="Search tasks to start timer"
          />
        </div>

        <div className="mt-2 max-h-72 overflow-y-auto">
          {!query.trim() && (
            <div className="px-2 py-6 text-center text-xs text-slate-400 dark:text-slate-500">
              Type to search for a task to track time against
            </div>
          )}
          {query.trim() && isFetching && (
            <div className="px-2 py-4 text-center text-xs text-slate-400 dark:text-slate-500">Searching…</div>
          )}
          {query.trim() && !isFetching && tasks.length === 0 && (
            <div className="px-2 py-6 text-center text-xs text-slate-400 dark:text-slate-500">
              No tasks match "{query}"
            </div>
          )}
          {tasks.map((t) => (
            <button
              key={t.uuid}
              onClick={() => handleStart(t.uuid)}
              disabled={startTimer.isPending || !userUuid}
              className="flex w-full items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-700/50"
            >
              <Icon name="Play" size={12} className="mt-1 shrink-0 text-brand-500" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
                  {t.title}
                </div>
                <div className="text-xs text-slate-400 dark:text-slate-500">
                  {t.projectKey}-{t.taskNumber}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
      <div className="border-t border-slate-100 px-3 py-2 dark:border-slate-700">
        <button
          onClick={() => {
            onClose();
            navigate('/timesheets');
          }}
          className="text-xs font-medium text-brand-500 hover:underline"
        >
          Open timesheets →
        </button>
      </div>
    </div>
  );
}

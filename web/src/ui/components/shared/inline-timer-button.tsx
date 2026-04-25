import { Pause, Play } from 'lucide-react';
import { useStartTimer, useStopTimer, useRunningTimer } from '@/core/hooks/use-timer';
import { useAuth } from '@/core/hooks/use-auth';

interface Props {
  taskUuid: string;
  size?: 'xs' | 'sm';
  onClickIntercept?: (e: React.MouseEvent) => void;
}

/**
 * Inline play/stop button for starting or stopping a time-tracking timer
 * scoped to a single task. Disabled when the user has a timer running on a
 * different task to prevent accidental cross-task timing.
 */
export function InlineTimerButton({ taskUuid, size = 'sm', onClickIntercept }: Props) {
  const { user } = useAuth();
  const { data: running } = useRunningTimer(user?.uuid);
  const start = useStartTimer();
  const stop = useStopTimer();

  if (!user) return null;

  const runningOnThis = !!running && running.task?.uuid === taskUuid;
  const runningOnOther = !!running && !runningOnThis;
  const dim = size === 'xs' ? 'h-5 w-5' : 'h-6 w-6';
  const icon = size === 'xs' ? 11 : 13;

  function handleClick(e: React.MouseEvent) {
    e.stopPropagation();
    onClickIntercept?.(e);
    if (runningOnThis && running) {
      stop.mutate(running.uuid);
    } else if (!runningOnOther) {
      start.mutate({ taskUuid, userUuid: user!.uuid });
    }
  }

  const label = runningOnThis
    ? 'Stop timer'
    : runningOnOther
      ? 'Stop the running timer first'
      : 'Start timer';

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={runningOnOther || start.isPending || stop.isPending}
      title={label}
      aria-label={label}
      className={`${dim} inline-flex shrink-0 items-center justify-center rounded ${
        runningOnThis
          ? 'bg-red-500 text-white hover:bg-red-600'
          : runningOnOther
            ? 'cursor-not-allowed text-slate-300 dark:text-slate-600'
            : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-200'
      }`}
    >
      {runningOnThis ? <Pause size={icon} /> : <Play size={icon} />}
    </button>
  );
}

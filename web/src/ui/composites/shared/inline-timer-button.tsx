import { useStartTimer, useStopTimer, useRunningTimer } from '@/core/hooks/use-timer';
import { Icon } from '@/ui/atoms';
import { useAuth } from '@/core/hooks/use-auth';
import { useUsers } from '@/core/hooks/use-users';
import { readFocusPref, usePomodoro } from '@/core/hooks/use-pomodoro';

interface Props {
  taskUuid: string;
  size?: 'xs' | 'sm';
  onClickIntercept?: (e: React.MouseEvent) => void;
}

/**
 * Inline play/stop button for starting or stopping a time-tracking timer
 * scoped to a single task. Falls back to the first workspace user when no
 * authenticated user is present (mirrors HeaderTimer's behaviour) so the
 * button stays usable in dev/preview sessions.
 */
export function InlineTimerButton({ taskUuid, size = 'sm', onClickIntercept }: Props) {
  const { user } = useAuth();
  const authUuid = (user as { uuid?: string } | null)?.uuid;
  const { data: usersData } = useUsers();
  const userUuid = authUuid ?? usersData?.items?.[0]?.uuid;
  const { data: running } = useRunningTimer(userUuid);
  const start = useStartTimer();
  const stop = useStopTimer();
  const pomodoro = usePomodoro();

  const runningOnThis = !!running && running.task?.uuid === taskUuid;
  const focusActiveOnThis = pomodoro.running && pomodoro.taskUuid === taskUuid;
  const runningOnOther = !!running && !runningOnThis;
  const dim = size === 'xs' ? 'h-5 w-5' : 'h-6 w-6';
  const icon = size === 'xs' ? 11 : 13;
  const noUser = !userUuid;

  function handleClick(e: React.MouseEvent) {
    e.stopPropagation();
    onClickIntercept?.(e);
    if (!userUuid) return;
    if (runningOnThis && running) {
      stop.mutate(running.uuid);
      pomodoro.stop();
    } else if (!runningOnOther) {
      const pref = readFocusPref();
      start.mutate(
        { taskUuid, userUuid },
        {
          onSuccess: () => {
            if (pref.enabled) pomodoro.start(pref.durationMinutes, { taskUuid });
          },
        },
      );
    }
  }

  const label = noUser
    ? 'Sign in to track time'
    : runningOnThis
      ? 'Stop timer'
      : runningOnOther
        ? 'Stop the running timer first'
        : 'Start timer';

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={noUser || runningOnOther || start.isPending || stop.isPending}
      title={label}
      aria-label={label}
      className={`${dim} inline-flex shrink-0 items-center justify-center rounded ${
        runningOnThis
          ? focusActiveOnThis
            ? 'bg-emerald-500 text-white hover:bg-emerald-600'
            : 'bg-red-500 text-white hover:bg-red-600'
          : noUser || runningOnOther
            ? 'cursor-not-allowed text-slate-300 dark:text-slate-600'
            : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-200'
      }`}
    >
      {runningOnThis
        ? <Icon name="Pause" size={icon} />
        : focusActiveOnThis
          ? <Icon name="Hourglass" size={icon} />
          : <Icon name="Play" size={icon} />}
    </button>
  );
}

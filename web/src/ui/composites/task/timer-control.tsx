import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/ui/atoms';
import { LIFECYCLE_STEP_ORDER, LifecycleStepKey, PENDING_STEPS } from '@/core/types/domain';
import { humanizeStatus } from '@/core/utils/formatters';
import { Button, Select } from '@/ui/primitives';
import {
  formatCountdown,
  readFocusPref,
  usePomodoro,
  writeFocusPref,
} from '@/core/hooks/use-pomodoro';

interface RunningTimer {
  uuid: string;
  taskId: number;
  startTime: string;
}

interface Props {
  taskId: number;
  taskUuid: string;
  userUuid: string | undefined;
  runningTimer: RunningTimer | null;
  onStart: (params: {
    taskUuid: string;
    userUuid: string;
    lifecycleStepKey?: string;
    category?: string;
  }) => void;
  onStop: (timerUuid: string) => void;
  startPending: boolean;
  stopPending: boolean;
}

function formatElapsed(startIso: string): string {
  const secs = Math.max(0, Math.floor((Date.now() - new Date(startIso).getTime()) / 1000));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function TimerControl({
  taskUuid,
  userUuid,
  runningTimer,
  onStart,
  onStop,
  startPending,
  stopPending,
}: Props) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const pomodoro = usePomodoro();
  const initialPref = readFocusPref();
  const [focusOn, setFocusOn] = useState(initialPref.enabled);
  const [focusMin, setFocusMin] = useState<string>(String(initialPref.durationMinutes));

  const isRunning = !!runningTimer;
  const focusActiveOnThis = pomodoro.running && pomodoro.taskUuid === taskUuid;

  // Tick every second so the elapsed time updates while running.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => setTick((v) => v + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRunning]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function handleStart() {
    if (!userUuid || !target) return;
    const isStep = target.startsWith('step:');
    const isCat = target.startsWith('category:');
    const dur = Math.max(1, Math.min(120, Number(focusMin) || 25));
    writeFocusPref({ enabled: focusOn, durationMinutes: dur });
    onStart({
      taskUuid,
      userUuid,
      ...(isStep ? { lifecycleStepKey: target.split(':')[1] } : {}),
      ...(isCat ? { category: target.split(':')[1] } : {}),
    });
    if (focusOn) {
      pomodoro.start(dur, { taskUuid });
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => undefined);
      }
    }
    setOpen(false);
    setTarget('');
  }

  function handleStop() {
    if (!runningTimer) return;
    onStop(runningTimer.uuid);
    pomodoro.stop();
    setOpen(false);
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-cy="timer-toggle"
        aria-label={isRunning ? 'Stop timer' : 'Start timer'}
        title={isRunning ? 'Timer running — click to manage' : 'Start timer'}
        onClick={() => setOpen((v) => !v)}
        className={
          isRunning
            ? 'flex h-7 items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-300 dark:hover:bg-blue-900/50'
            : 'flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-brand-400 hover:bg-brand-50 hover:text-brand-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-brand-500 dark:hover:bg-brand-900/20 dark:hover:text-brand-300'
        }
      >
        {isRunning ? (
          <>
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-500" />
            </span>
            <span className="tabular-nums">{formatElapsed(runningTimer!.startTime)}</span>
            {focusActiveOnThis && (
              <span
                className="ml-1 inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                title={`Focus session — ${formatCountdown(pomodoro.remainingMs)} left`}
              >
                <Icon name="Hourglass" size={9} />
                {formatCountdown(pomodoro.remainingMs)}
              </span>
            )}
          </>
        ) : (
          <Icon name="Play" size="sm" />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Timer"
          data-cy="timer-popover"
          className="absolute right-0 top-9 z-30 w-72 overflow-hidden rounded-lg border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-800"
        >
          {isRunning ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                <Icon name="Clock" size="sm" className="text-blue-500" />
                <span>
                  Running since{' '}
                  <span className="font-medium">
                    {new Date(runningTimer!.startTime).toLocaleTimeString()}
                  </span>
                </span>
              </div>
              <div className="rounded-md bg-slate-50 px-2 py-1.5 text-center font-mono text-lg tabular-nums text-slate-900 dark:bg-slate-900 dark:text-white">
                {formatElapsed(runningTimer!.startTime)}
              </div>
              {focusActiveOnThis && (
                <div className="flex items-center justify-center gap-2 rounded-md bg-emerald-50 px-2 py-1 text-xs text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300">
                  <Icon name="Hourglass" size={12} />
                  Focus ends in <span className="font-mono font-semibold">{formatCountdown(pomodoro.remainingMs)}</span>
                </div>
              )}
              <Button
                data-cy="timer-stop"
                variant="danger"
                size="sm"
                className="w-full"
                disabled={stopPending}
                onClick={handleStop}
              >
                <Icon name="Square" size={12} /> Stop timer
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Log time to
              </label>
              <Select
                data-cy="timer-target"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className="h-8 w-full text-xs"
              >
                <option value="">Select a target...</option>
                {LIFECYCLE_STEP_ORDER.filter(
                  (s) => !PENDING_STEPS.includes(s) && s !== LifecycleStepKey.Deployed,
                ).map((k) => (
                  <option key={k} value={`step:${k}`}>
                    {humanizeStatus(k)}
                  </option>
                ))}
                <option value="category:SUPPORT">Support</option>
                <option value="category:DOCUMENTATION">Documentation</option>
              </Select>
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-slate-100 bg-slate-50 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900/40">
                <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={focusOn}
                    onChange={(e) => setFocusOn(e.target.checked)}
                    data-cy="focus-toggle"
                    className="rounded border-slate-300 dark:border-slate-600"
                  />
                  <Icon name="Hourglass" size={12} className="text-emerald-600 dark:text-emerald-400" />
                  Focus session
                </label>
                <div className="ml-auto flex shrink-0 items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={focusMin}
                    onChange={(e) => setFocusMin(e.target.value)}
                    disabled={!focusOn}
                    data-cy="focus-duration"
                    aria-label="Focus session duration in minutes"
                    className="h-6 w-12 rounded border border-slate-200 bg-white px-1.5 text-right text-xs disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <span>min</span>
                </div>
              </div>
              <Button
                data-cy="timer-start"
                size="sm"
                className="w-full"
                disabled={startPending || !userUuid || !target}
                onClick={handleStart}
              >
                {focusOn ? <Icon name="Hourglass" size={12} /> : <Icon name="Play" size={12} />}
                {focusOn ? 'Start focus session' : 'Start timer'}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

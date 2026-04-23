import { useEffect, useRef, useState } from 'react';
import { Clock, Play, Square } from 'lucide-react';
import { LIFECYCLE_STEP_ORDER, LifecycleStepKey, PENDING_STEPS } from '@/core/types/domain';
import { humanizeStatus } from '@/core/utils/formatters';
import { Button } from '@/ui/primitives/button';
import { Select } from '@/ui/primitives/input';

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

  const isRunning = !!runningTimer;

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
    onStart({
      taskUuid,
      userUuid,
      ...(isStep ? { lifecycleStepKey: target.split(':')[1] } : {}),
      ...(isCat ? { category: target.split(':')[1] } : {}),
    });
    setOpen(false);
    setTarget('');
  }

  function handleStop() {
    if (!runningTimer) return;
    onStop(runningTimer.uuid);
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
          </>
        ) : (
          <Play size={14} />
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
                <Clock size={14} className="text-blue-500" />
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
              <Button
                data-cy="timer-stop"
                variant="danger"
                size="sm"
                className="w-full"
                disabled={stopPending}
                onClick={handleStop}
              >
                <Square size={12} /> Stop timer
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
              <Button
                data-cy="timer-start"
                size="sm"
                className="w-full"
                disabled={startPending || !userUuid || !target}
                onClick={handleStart}
              >
                <Play size={12} /> Start timer
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

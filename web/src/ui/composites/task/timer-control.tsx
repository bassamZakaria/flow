import { RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/ui/atoms';
import { Button, Select } from '@/ui/primitives';

interface RunningTimer {
  uuid: string;
  taskId: number;
  startTime: string;
}

export interface TimerStartParams {
  taskUuid: string;
  userUuid: string;
  lifecycleStepKey?: string;
  category?: string;
}

interface Props {
  taskId: number;
  taskUuid: string;
  userUuid: string | undefined;
  runningTimer: RunningTimer | null;
  onStart: (params: TimerStartParams) => void;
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

const TIME_CATEGORIES = [
  { value: 'category:DEVELOPMENT', label: 'Development' },
  { value: 'category:DESIGN', label: 'Design' },
  { value: 'category:REVIEW', label: 'Review' },
  { value: 'category:SUPPORT', label: 'Support' },
  { value: 'category:DOCUMENTATION', label: 'Documentation' },
  { value: 'category:TESTING', label: 'Testing' },
  { value: 'category:MEETING', label: 'Meeting' },
];

interface PopoverProps {
  taskUuid: string;
  userUuid: string | undefined;
  runningTimer: RunningTimer | null;
  onStart: (params: TimerStartParams) => void;
  onStop: (timerUuid: string) => void;
  startPending: boolean;
  stopPending: boolean;
  onClose: () => void;
  triggerRef: RefObject<HTMLElement | null>;
  align?: 'left' | 'right';
}

const POPOVER_WIDTH = 288;
const POPOVER_GAP = 4;

export function TimerPopover({
  taskUuid,
  userUuid,
  runningTimer,
  onStart,
  onStop,
  startPending,
  stopPending,
  onClose,
  triggerRef,
  align = 'right',
}: PopoverProps) {
  const [target, setTarget] = useState('');
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const isRunning = !!runningTimer;

  useLayoutEffect(() => {
    function place() {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const top = rect.bottom + POPOVER_GAP;
      const rawLeft = align === 'left' ? rect.left : rect.right - POPOVER_WIDTH;
      const left = Math.max(8, Math.min(rawLeft, window.innerWidth - POPOVER_WIDTH - 8));
      setPos({ top, left });
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [triggerRef, align]);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      const target = e.target as Node;
      if (popoverRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose, triggerRef]);

  function handleStart() {
    if (!userUuid || !target) return;
    const isCat = target.startsWith('category:');
    onStart({
      taskUuid,
      userUuid,
      ...(isCat ? { category: target.split(':')[1] } : {}),
    });
    setTarget('');
    onClose();
  }

  function handleStop() {
    if (!runningTimer) return;
    onStop(runningTimer.uuid);
    onClose();
  }

  if (!pos) return null;

  return createPortal(
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="Timer"
      data-cy="timer-popover"
      style={{ position: 'fixed', top: pos.top, left: pos.left, width: POPOVER_WIDTH }}
      className="z-50 overflow-hidden rounded-lg border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-800"
      onClick={(e) => e.stopPropagation()}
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
            <option value="">Select a category...</option>
            {TIME_CATEGORIES.map(({ value, label }) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </Select>
          <Button
            data-cy="timer-start"
            size="sm"
            className="w-full"
            disabled={startPending || !userUuid || !target}
            onClick={handleStart}
          >
            <Icon name="Play" size={12} />
            Start timer
          </Button>
        </div>
      )}
    </div>,
    document.body,
  );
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
  const triggerRef = useRef<HTMLButtonElement>(null);

  const isRunning = !!runningTimer;

  const [, setTick] = useState(0);
  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => setTick((v) => v + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRunning]);

  return (
    <div className="relative">
      <button
        ref={triggerRef}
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
          <Icon name="Play" size="sm" />
        )}
      </button>

      {open && (
        <TimerPopover
          taskUuid={taskUuid}
          userUuid={userUuid}
          runningTimer={runningTimer}
          onStart={onStart}
          onStop={onStop}
          startPending={startPending}
          stopPending={stopPending}
          onClose={() => setOpen(false)}
          triggerRef={triggerRef}
        />
      )}
    </div>
  );
}

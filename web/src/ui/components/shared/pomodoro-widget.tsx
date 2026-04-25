import { useCallback, useEffect, useRef, useState } from 'react';
import { Coffee, Hourglass, Pause, Play, RotateCcw, Settings } from 'lucide-react';
import { useClickOutside } from '@/core/hooks/use-click-outside';

type Phase = 'idle' | 'work' | 'break';

const LS_KEY = 'fp-pomodoro-config';

interface PomodoroConfig {
  workMinutes: number;
  breakMinutes: number;
}

function loadConfig(): PomodoroConfig {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PomodoroConfig>;
      return {
        workMinutes: clampMinutes(parsed.workMinutes, 25),
        breakMinutes: clampMinutes(parsed.breakMinutes, 5),
      };
    }
  } catch { /* ignore */ }
  return { workMinutes: 25, breakMinutes: 5 };
}

function clampMinutes(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(120, Math.round(n)));
}

function saveConfig(cfg: PomodoroConfig) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(cfg)); } catch { /* ignore */ }
}

function formatCountdown(msRemaining: number): string {
  const totalSeconds = Math.max(0, Math.ceil(msRemaining / 1000));
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function notify(title: string, body: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try { new Notification(title, { body }); } catch { /* ignore */ }
  }
}

export function PomodoroWidget() {
  const [config, setConfig] = useState<PomodoroConfig>(loadConfig);
  const [phase, setPhase] = useState<Phase>('idle');
  const [paused, setPaused] = useState(false);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [remaining, setRemaining] = useState<number>(0);
  const [open, setOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const ref = useClickOutside<HTMLDivElement>(() => { setOpen(false); setShowSettings(false); }, open);
  const remainingOnPauseRef = useRef<number>(0);

  const phaseMs = useCallback(
    (p: Phase) => (p === 'break' ? config.breakMinutes : config.workMinutes) * 60_000,
    [config],
  );

  const start = useCallback((next: Phase) => {
    const now = Date.now();
    setPhase(next);
    setEndsAt(now + phaseMs(next));
    setRemaining(phaseMs(next));
    setPaused(false);
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => undefined);
    }
  }, [phaseMs]);

  const reset = useCallback(() => {
    setPhase('idle');
    setEndsAt(null);
    setRemaining(0);
    setPaused(false);
  }, []);

  const togglePause = useCallback(() => {
    if (phase === 'idle') return;
    if (!paused) {
      if (endsAt) remainingOnPauseRef.current = endsAt - Date.now();
      setPaused(true);
      setEndsAt(null);
    } else {
      const newEnd = Date.now() + remainingOnPauseRef.current;
      setEndsAt(newEnd);
      setPaused(false);
    }
  }, [endsAt, paused, phase]);

  useEffect(() => {
    if (phase === 'idle' || paused || !endsAt) return;
    const id = setInterval(() => {
      const left = endsAt - Date.now();
      if (left <= 0) {
        const finished = phase;
        if (finished === 'work') {
          notify('Work session done', 'Time for a break ☕');
          start('break');
        } else {
          notify('Break over', 'Back to focus ⏳');
          start('work');
        }
      } else {
        setRemaining(left);
      }
    }, 250);
    return () => clearInterval(id);
  }, [phase, paused, endsAt, start]);

  const label =
    phase === 'idle'
      ? 'Focus'
      : paused
      ? `Paused · ${formatCountdown(remainingOnPauseRef.current)}`
      : formatCountdown(remaining);

  const pillClasses =
    phase === 'work'
      ? 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
      : phase === 'break'
      ? 'bg-orange-500/10 text-orange-700 ring-orange-500/40 dark:bg-orange-500/15 dark:text-orange-300'
      : 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700';

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium ring-1 ring-inset transition-colors ${pillClasses}`}
        aria-label={`Pomodoro timer: ${label}`}
      >
        {phase === 'break' ? <Coffee size={13} /> : <Hourglass size={13} />}
        {label}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1 w-60 overflow-hidden rounded-lg border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          {!showSettings ? (
            <>
              <div className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {phase === 'idle' ? 'Pomodoro' : phase === 'work' ? 'Focus session' : 'Break'}
              </div>
              <div className="mb-3 text-xl font-mono text-slate-900 dark:text-white">{label}</div>
              <div className="flex flex-wrap items-center gap-2">
                {phase === 'idle' ? (
                  <button
                    type="button"
                    onClick={() => start('work')}
                    className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded bg-brand-600 px-2.5 text-xs font-semibold text-white hover:bg-brand-700"
                  >
                    <Play size={12} /> Start focus
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={togglePause}
                      className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded bg-slate-900 px-2.5 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                    >
                      {paused ? <Play size={12} /> : <Pause size={12} />}
                      {paused ? 'Resume' : 'Pause'}
                    </button>
                    <button
                      type="button"
                      onClick={reset}
                      className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      <RotateCcw size={12} /> Reset
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setShowSettings(true)}
                  className="ml-auto inline-flex h-7 items-center gap-1 rounded px-1.5 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                  aria-label="Pomodoro settings"
                >
                  <Settings size={12} />
                </button>
              </div>
            </>
          ) : (
            <PomodoroSettings
              config={config}
              onSave={(next) => {
                setConfig(next);
                saveConfig(next);
                setShowSettings(false);
                if (phase !== 'idle') reset();
              }}
              onCancel={() => setShowSettings(false)}
            />
          )}
        </div>
      )}
    </div>
  );
}

function PomodoroSettings({
  config,
  onSave,
  onCancel,
}: {
  config: PomodoroConfig;
  onSave: (c: PomodoroConfig) => void;
  onCancel: () => void;
}) {
  const [work, setWork] = useState(String(config.workMinutes));
  const [brk, setBrk] = useState(String(config.breakMinutes));
  return (
    <div className="space-y-2 text-xs">
      <div className="mb-1 font-semibold text-slate-700 dark:text-slate-300">Intervals (minutes)</div>
      <label className="flex items-center gap-2">
        <span className="w-12 shrink-0 text-slate-500 dark:text-slate-400">Focus</span>
        <input
          type="number"
          min={1}
          max={120}
          value={work}
          onChange={(e) => setWork(e.target.value)}
          className="h-7 w-16 rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
        />
      </label>
      <label className="flex items-center gap-2">
        <span className="w-12 shrink-0 text-slate-500 dark:text-slate-400">Break</span>
        <input
          type="number"
          min={1}
          max={120}
          value={brk}
          onChange={(e) => setBrk(e.target.value)}
          className="h-7 w-16 rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
        />
      </label>
      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-7 items-center rounded px-2 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onSave({
            workMinutes: clampMinutes(work, 25),
            breakMinutes: clampMinutes(brk, 5),
          })}
          className="inline-flex h-7 items-center rounded bg-brand-600 px-2.5 text-xs font-semibold text-white hover:bg-brand-700"
        >
          Save
        </button>
      </div>
    </div>
  );
}

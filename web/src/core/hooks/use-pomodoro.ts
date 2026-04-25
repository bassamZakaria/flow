import { useCallback, useEffect, useState } from 'react';

const STATE_KEY = 'fp-pomodoro-state';
const PREF_KEY = 'fp-focus-pref';
const EVT = 'flow-pomodoro-changed';
const DONE_EVT = 'flow-pomodoro-finished';

interface PomodoroState {
  endsAt: number; // epoch ms
  durationMs: number;
  label?: string;
  taskUuid?: string;
}

interface FocusPref {
  enabled: boolean;
  durationMinutes: number;
}

function readState(): PomodoroState | null {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PomodoroState;
    if (typeof parsed.endsAt !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeState(s: PomodoroState | null): void {
  if (s) localStorage.setItem(STATE_KEY, JSON.stringify(s));
  else localStorage.removeItem(STATE_KEY);
  window.dispatchEvent(new Event(EVT));
}

export function readFocusPref(): FocusPref {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FocusPref>;
      return {
        enabled: !!parsed.enabled,
        durationMinutes: clamp(Number(parsed.durationMinutes), 25),
      };
    }
  } catch { /* ignore */ }
  return { enabled: false, durationMinutes: 25 };
}

export function writeFocusPref(p: FocusPref): void {
  localStorage.setItem(PREF_KEY, JSON.stringify(p));
}

function clamp(n: number, fb: number): number {
  if (!Number.isFinite(n)) return fb;
  return Math.max(1, Math.min(120, Math.round(n)));
}

/**
 * App-wide pomodoro / focus countdown. Persists across reloads via
 * localStorage and broadcasts changes (start/stop/finish) on a window event
 * so any consumer (header pill, inline timer, etc.) stays in sync.
 *
 * Auto-stop: when the countdown reaches 0, fires `flow-pomodoro-finished`
 * (consumers stop the actual time-tracking timer in response).
 */
export function usePomodoro() {
  const [state, setState] = useState<PomodoroState | null>(readState);
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    function refresh() { setState(readState()); }
    window.addEventListener(EVT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(EVT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  // Tick once a second while a session is running.
  useEffect(() => {
    if (!state) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [state?.endsAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Detect finish: when remaining drops to ≤0, clear state + emit DONE_EVT.
  useEffect(() => {
    if (!state) return;
    const remaining = state.endsAt - now;
    if (remaining > 0) return;
    writeState(null);
    window.dispatchEvent(new CustomEvent(DONE_EVT, { detail: { taskUuid: state.taskUuid, label: state.label } }));
  }, [now, state]);

  const start = useCallback((durationMinutes: number, opts?: { label?: string; taskUuid?: string }) => {
    const dur = clamp(durationMinutes, 25) * 60_000;
    writeState({ endsAt: Date.now() + dur, durationMs: dur, label: opts?.label, taskUuid: opts?.taskUuid });
    setNow(Date.now());
  }, []);

  const stop = useCallback(() => {
    writeState(null);
  }, []);

  const remainingMs = state ? Math.max(0, state.endsAt - now) : 0;
  const running = !!state && remainingMs > 0;

  return {
    running,
    remainingMs,
    durationMs: state?.durationMs ?? 0,
    label: state?.label,
    taskUuid: state?.taskUuid,
    start,
    stop,
  };
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const POMODORO_DONE_EVENT = DONE_EVT;

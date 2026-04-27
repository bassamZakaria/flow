import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Icon } from '@/ui/atoms/icon';

interface Props {
  isSaving: boolean;
  dirty: boolean;
  lastSavedAt: number | null;
  saveError: Error | null;
  onSaveNow: () => void;
  readOnly?: boolean;
}

function formatRelative(ts: number, now: number): string {
  const seconds = Math.max(0, Math.floor((now - ts) / 1000));
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}

export function SaveStatePill({ isSaving, dirty, lastSavedAt, saveError, onSaveNow, readOnly }: Props) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, []);

  if (readOnly) return null;

  if (saveError) {
    return (
      <button
        type="button"
        onClick={onSaveNow}
        className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700 ring-1 ring-inset ring-red-200 transition-colors hover:bg-red-100 dark:bg-red-900/30 dark:text-red-300 dark:ring-red-800 dark:hover:bg-red-900/50"
        aria-label="Save failed — retry"
      >
        <Icon name="AlertCircle" size="xs" /> Save failed — retry
      </button>
    );
  }

  if (isSaving) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-blue-500" />
        </span>
        Saving…
      </span>
    );
  }

  if (dirty) {
    return (
      <button
        type="button"
        onClick={onSaveNow}
        className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700 ring-1 ring-inset ring-amber-200 transition-colors hover:bg-amber-100 dark:bg-amber-900/30 dark:text-amber-300 dark:ring-amber-800 dark:hover:bg-amber-900/50"
        title="Save now (⌘S)"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden />
        Unsaved
        <kbd className="rounded border border-amber-300 bg-amber-100/60 px-1 py-0 text-[9px] font-medium text-amber-700 dark:border-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
          ⌘S
        </kbd>
      </button>
    );
  }

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset',
        'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:ring-emerald-800',
      )}
      title="Auto-save is on (⌘S to force save)"
    >
      <Icon name="Check" size="xs" />
      <span className="font-medium">Saved</span>
      {lastSavedAt && <span className="opacity-70">{formatRelative(lastSavedAt, now)}</span>}
    </span>
  );
}

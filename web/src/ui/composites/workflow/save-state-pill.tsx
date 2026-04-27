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
        className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300 dark:hover:bg-red-900/50"
        aria-label="Save failed — retry"
      >
        <Icon name="AlertCircle" size="xs" /> Save failed — retry
      </button>
    );
  }

  if (isSaving) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-500" />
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
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-300 dark:hover:bg-amber-900/50"
        title="Save now (⌘S)"
      >
        <Icon name="Save" size="xs" /> Unsaved
      </button>
    );
  }

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
        'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300',
      )}
      title="Auto-save is on (⌘S to force save)"
    >
      <Icon name="Check" size="xs" />
      Saved {lastSavedAt ? formatRelative(lastSavedAt, now) : ''}
    </span>
  );
}

import { useState } from 'react';
import { Button } from '@/ui/primitives';

interface Props {
  x: number;
  y: number;
  userName: string;
  toSquadName: string;
  initialCapacity: number;
  onCancel: () => void;
  onConfirm: (capacity: number, moveInstead: boolean) => void;
}

export function CapacityPopover({
  x,
  y,
  userName,
  toSquadName,
  initialCapacity,
  onCancel,
  onConfirm,
}: Props) {
  const [capacity, setCapacity] = useState(String(initialCapacity));
  const [moveInstead, setMoveInstead] = useState(false);

  const n = Math.max(0, Math.min(100, parseInt(capacity, 10) || 0));

  return (
    <>
      <div
        className="fixed inset-0 z-dropdown"
        onClick={onCancel}
        aria-hidden="true"
      />
      <div
        className="fixed z-modal w-72 rounded-lg border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-800"
        style={{
          left: Math.min(x, window.innerWidth - 300),
          top: Math.min(y, window.innerHeight - 200),
        }}
        role="dialog"
        aria-label="Assign to squad"
      >
        <div className="mb-2 text-xs text-slate-500 dark:text-slate-400 truncate">
          <span className="font-medium text-slate-700 dark:text-slate-200">{userName}</span> →{' '}
          <span className="font-medium text-slate-700 dark:text-slate-200">{toSquadName}</span>
        </div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
          Capacity %
        </label>
        <input
          type="number"
          min={0}
          max={100}
          value={capacity}
          onChange={(e) => setCapacity(e.target.value)}
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') onConfirm(n, moveInstead);
            if (e.key === 'Escape') onCancel();
          }}
          className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-sm dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-brand"
        />
        <label className="mt-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <input
            type="checkbox"
            checked={moveInstead}
            onChange={(e) => setMoveInstead(e.target.checked)}
          />
          Remove from source squad (move instead of copy)
        </label>
        <div className="mt-3 flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button size="sm" onClick={() => onConfirm(n, moveInstead)}>
            {moveInstead ? 'Move' : 'Assign'}
          </Button>
        </div>
      </div>
    </>
  );
}

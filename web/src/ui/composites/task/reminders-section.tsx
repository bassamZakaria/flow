import { useState } from 'react';
import { Icon } from '@/ui/atoms';
import {
  useCreateReminder,
  useDeleteReminder,
  useRemindersForTask,
} from '@/core/hooks/use-reminders';
import { Button } from '@/ui/primitives';

interface Props {
  taskUuid: string;
}

function formatTrigger(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function toDateTimeLocalValue(iso?: string): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 60 * 60_000);
  // strip seconds + tz into the <input type="datetime-local"> format
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function RemindersSection({ taskUuid }: Props) {
  const { data } = useRemindersForTask(taskUuid);
  const createReminder = useCreateReminder();
  const deleteReminder = useDeleteReminder();
  const [adding, setAdding] = useState(false);
  const [triggerAt, setTriggerAt] = useState<string>(() => toDateTimeLocalValue());
  const [note, setNote] = useState('');

  const reminders = (data ?? []).filter((r) => !r.firedAt);
  const fired = (data ?? []).filter((r) => r.firedAt);

  function handleSubmit() {
    if (!triggerAt) return;
    const iso = new Date(triggerAt).toISOString();
    createReminder.mutate(
      { taskUuid, triggerAt: iso, note: note.trim() || undefined },
      {
        onSuccess: () => {
          setAdding(false);
          setNote('');
          setTriggerAt(toDateTimeLocalValue());
        },
      },
    );
  }

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          <Icon name="AlarmClock" size={12} /> Reminders
        </h3>
        {!adding && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setAdding(true)}
            aria-label="Add reminder"
          >
            <Icon name="Plus" size={13} /> Add
          </Button>
        )}
      </div>

      {adding && (
        <div className="flex flex-col gap-2 rounded-md border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-800/50">
          <label className="text-xs text-slate-600 dark:text-slate-400">
            When
            <input
              type="datetime-local"
              value={triggerAt}
              onChange={(e) => setTriggerAt(e.target.value)}
              className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="text-xs text-slate-600 dark:text-slate-400">
            Note (optional)
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Follow up with Alice"
              className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
          <div className="flex items-center justify-end gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => { setAdding(false); setNote(''); }}
              disabled={createReminder.isPending}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSubmit}
              disabled={createReminder.isPending || !triggerAt}
            >
              Set reminder
            </Button>
          </div>
        </div>
      )}

      {reminders.length === 0 && fired.length === 0 && !adding && (
        <p className="text-xs text-slate-400 dark:text-slate-500">No reminders set.</p>
      )}

      {reminders.length > 0 && (
        <ul className="space-y-1">
          {reminders.map((r) => (
            <li
              key={r.uuid}
              className="group flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <Icon name="AlarmClock" size={12} className="shrink-0 text-rose-500" />
              <span className="font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                {formatTrigger(r.triggerAt)}
              </span>
              {r.note && (
                <span className="truncate text-slate-500 dark:text-slate-400">— {r.note}</span>
              )}
              <button
                type="button"
                onClick={() => deleteReminder.mutate(r.uuid)}
                disabled={deleteReminder.isPending}
                className="ml-auto rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-500 group-hover:opacity-100 dark:hover:bg-red-900/30"
                aria-label="Delete reminder"
              >
                <Icon name="Trash2" size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {fired.length > 0 && (
        <details className="text-xs text-slate-500 dark:text-slate-400">
          <summary className="cursor-pointer">
            {fired.length} fired reminder{fired.length === 1 ? '' : 's'}
          </summary>
          <ul className="mt-1 space-y-1 pl-3">
            {fired.map((r) => (
              <li key={r.uuid} className="text-slate-400 dark:text-slate-500 line-through">
                {formatTrigger(r.triggerAt)}
                {r.note ? ` — ${r.note}` : ''}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

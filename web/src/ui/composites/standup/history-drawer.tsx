import clsx from 'clsx';
import { Icon } from '@/ui/atoms';
import { StandupHistoryItem } from '@/core/types/standup';
import { formatDuration } from '@/core/utils/formatters';

interface Props {
  open: boolean;
  onClose: () => void;
  items: StandupHistoryItem[];
  activeUuid: string | null;
  onSelect: (item: StandupHistoryItem) => void;
}

export function StandupHistoryDrawer({ open, onClose, items, activeUuid, onSelect }: Props) {
  return (
    <>
      <div
        className={clsx(
          'fixed inset-0 z-30 bg-black/30 transition-opacity',
          open ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={onClose}
        aria-hidden
      />
      <aside
        className={clsx(
          'fixed right-0 top-0 z-dropdown flex h-full w-[320px] flex-col border-l border-slate-200 bg-white shadow-xl transition-transform duration-200 dark:border-slate-700 dark:bg-slate-800',
          open ? 'translate-x-0' : 'translate-x-full',
        )}
        role="dialog"
        aria-label="Standup history"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
            <Icon name="History" size="sm" /> Report history
          </h3>
          <button
            onClick={onClose}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700"
            aria-label="Close history"
          >
            <Icon name="X" size="sm" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="p-4 text-center text-sm text-slate-500 dark:text-slate-400">No saved reports yet.</div>
          ) : (
            <div className="space-y-0.5">
              {items.map((h) => (
                <button
                  key={h.uuid}
                  onClick={() => onSelect(h)}
                  className={clsx(
                    'flex w-full flex-col items-start gap-0.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-slate-50 dark:hover:bg-slate-700',
                    activeUuid === h.uuid
                      ? 'bg-brand-500/10 text-brand-500 dark:text-brand-300'
                      : 'text-slate-700 dark:text-slate-300',
                  )}
                >
                  <span className="truncate font-medium">{h.reportDate}</span>
                  <span className="truncate text-xs text-slate-400">
                    {h.totalMembers} members · {formatDuration(h.totalMinutesLogged)}
                    {h.totalOverdue > 0 && (
                      <span className="ml-1 text-red-500">· {h.totalOverdue} overdue</span>
                    )}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

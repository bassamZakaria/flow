import { Dialog } from '@/ui/primitives/dialog';
import { formatShortcut } from '@/core/hooks/use-hotkeys';

interface ShortcutGroup {
  title: string;
  items: Array<{ keys: { key: string; ctrl?: boolean; shift?: boolean; alt?: boolean }; label: string }>;
}

const GROUPS: ShortcutGroup[] = [
  {
    title: 'Navigation',
    items: [
      { keys: { key: 'g', shift: true }, label: 'Go to Dashboard' },
      { keys: { key: 'p', shift: true }, label: 'Go to Projects' },
      { keys: { key: 't', shift: true }, label: 'Go to Timesheets' },
      { keys: { key: 'w', shift: true }, label: 'Go to Workload' },
    ],
  },
  {
    title: 'Tasks',
    items: [
      { keys: { key: 'n' }, label: 'New task' },
      { keys: { key: 'Escape' }, label: 'Close dialog / deselect' },
      { keys: { key: 'f', ctrl: true }, label: 'Focus search' },
    ],
  },
  {
    title: 'General',
    items: [
      { keys: { key: 'k', ctrl: true }, label: 'Open command palette' },
      { keys: { key: '?' }, label: 'Show keyboard shortcuts' },
      { keys: { key: 'd', shift: true }, label: 'Toggle dark/light mode' },
    ],
  },
];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ShortcutsDialog({ open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Keyboard shortcuts" size="md">
      <div className="space-y-5">
        {GROUPS.map((g) => (
          <div key={g.title}>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {g.title}
            </h3>
            <div className="space-y-1.5">
              {g.items.map((item) => (
                <div key={item.label} className="flex items-center justify-between py-1">
                  <span className="text-sm text-slate-700 dark:text-slate-300">{item.label}</span>
                  <kbd className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    {formatShortcut(item.keys)}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Dialog>
  );
}

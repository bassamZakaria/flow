import { Icon } from '@/ui/atoms';

interface Props {
  onSave: () => void;
  onSaveAsNew: () => void;
  onReset: () => void;
  saving: boolean;
}

export function ViewChangesBanner({ onSave, onSaveAsNew, onReset, saving }: Props) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
      <span className="truncate">This view has unsaved changes</span>
      <div className="ml-auto flex items-center gap-1.5">
        <button
          type="button"
          onClick={onReset}
          disabled={saving}
          className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded px-2 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50 dark:text-amber-300 dark:hover:bg-amber-900/40"
        >
          <Icon name="RotateCcw" size={11} /> Reset
        </button>
        <button
          type="button"
          onClick={onSaveAsNew}
          disabled={saving}
          className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded px-2 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50 dark:text-amber-300 dark:hover:bg-amber-900/40"
        >
          Save as new
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded bg-amber-500 px-2 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
        >
          <Icon name="Save" size={11} /> Save
        </button>
      </div>
    </div>
  );
}

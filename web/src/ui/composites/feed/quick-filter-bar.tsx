import { Chip } from '@/ui/primitives';
import type { PresetCounts } from '@/core/api/endpoints/tasks.api';
import type { SavedView } from '@/core/types/view';
import { SMART_PRESETS, type SmartPresetId } from '@/core/types/smart-preset';

export interface QuickFilterBarProps {
  /** Currently active built-in smart preset, if any. */
  activePresetId: SmartPresetId | null;
  onPresetChange: (id: SmartPresetId | null) => void;

  /** Live counts. Falsy entries render as a muted dash on each chip. */
  counts: PresetCounts | undefined;

  /** SavedViews flagged with config.pinnedAsChip render after the smart presets. */
  pinnedViews: SavedView[];
  /** Currently active SavedView (the one whose filters are merged in). */
  activeViewUuid: string | undefined;
  onPinnedViewClick: (view: SavedView) => void;

  /** Opens the "manage pinned views" popover. */
  onManagePinned?: () => void;
}

export function QuickFilterBar({
  activePresetId,
  onPresetChange,
  counts,
  pinnedViews,
  activeViewUuid,
  onPinnedViewClick,
  onManagePinned,
}: QuickFilterBarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Quick filters"
      className="flex flex-nowrap items-center gap-1.5 overflow-x-auto rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-800/40 [&::-webkit-scrollbar]:hidden"
      style={{ scrollbarWidth: 'none' }}
    >
      {SMART_PRESETS.map((preset) => {
        const count = counts?.[preset.countKey] ?? null;
        const selected = activePresetId === preset.id;
        return (
          <Chip
            key={preset.id}
            tone={preset.warning ? 'danger' : selected ? 'brand' : 'neutral'}
            selected={selected}
            iconLeft={preset.icon}
            onClick={() => onPresetChange(selected ? null : preset.id)}
            data-cy={`smart-preset-${preset.id}`}
            className="shrink-0 whitespace-nowrap"
          >
            <span>{preset.label}</span>
            <span
              aria-label={`${count ?? 0} matching tasks`}
              className={
                'ml-1.5 rounded px-1 text-[11px] ' +
                (selected
                  ? 'bg-white/40 text-current dark:bg-white/10'
                  : 'text-slate-400 dark:text-slate-500')
              }
            >
              {count ?? '–'}
            </span>
          </Chip>
        );
      })}

      {pinnedViews.length > 0 && (
        <span
          aria-hidden
          className="mx-1 h-4 w-px shrink-0 bg-slate-200 dark:bg-slate-700"
        />
      )}

      {pinnedViews.map((view) => {
        const selected = view.uuid === activeViewUuid && activePresetId === null;
        return (
          <Chip
            key={view.uuid}
            tone={selected ? 'brand' : 'neutral'}
            selected={selected}
            iconLeft="Star"
            onClick={() => onPinnedViewClick(view)}
            data-cy={`pinned-view-${view.uuid}`}
            className="shrink-0 whitespace-nowrap"
          >
            {view.name}
          </Chip>
        );
      })}

      {onManagePinned && (
        <button
          type="button"
          onClick={onManagePinned}
          aria-label="Pin a saved view"
          title="Pin a saved view"
          className="ml-auto shrink-0 rounded-full px-2.5 py-1 text-xs font-medium text-slate-500 ring-1 ring-inset ring-dashed ring-slate-300 transition hover:text-slate-700 hover:ring-slate-400 dark:text-slate-400 dark:ring-slate-600 dark:hover:text-slate-200"
        >
          + Pin a view
        </button>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/ui/atoms';
import { useNavigate } from 'react-router-dom';
import type { SavedView, ViewType } from '@/core/types/view';
import { EMPTY_VIEW_CONFIG } from '@/core/types/view';
import { ViewTab } from './view-tab';
import { ViewActionsMenu } from './view-actions-menu';
import { AddViewMenu } from './add-view-menu';
import { ViewSettingsDialog } from './view-settings-dialog';
import {
  useCreateView, useDeleteView, useDuplicateView, useReorderViews, useUpdateView,
} from '@/core/hooks/use-views';

interface Props {
  projectUuid: string;
  views: SavedView[];
  activeUuid: string | undefined;
  isDirty: boolean;
}

const MAX_VISIBLE = 6;

export function ViewTabBar({ projectUuid, views, activeUuid, isDirty }: Props) {
  const navigate = useNavigate();
  const create = useCreateView();
  const update = useUpdateView();
  const duplicate = useDuplicateView();
  const remove = useDeleteView();
  const reorder = useReorderViews();

  const [settingsView, setSettingsView] = useState<SavedView | null>(null);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [dragUuid, setDragUuid] = useState<string | null>(null);
  const overflowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!overflowOpen) return;
    function handleClick(e: MouseEvent) {
      if (overflowRef.current && !overflowRef.current.contains(e.target as Node)) setOverflowOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [overflowOpen]);

  const pinned = views.filter((v) => v.isPinned);
  const unpinned = views.filter((v) => !v.isPinned);
  const visibleTabs = pinned.slice(0, MAX_VISIBLE);
  const overflowTabs = [...pinned.slice(MAX_VISIBLE), ...unpinned];

  const hrefFor = (v: SavedView) => `/${v.viewType}/${projectUuid}/v/${v.uuid}`;

  async function handleCreate(viewType: ViewType) {
    const created = await create.mutateAsync({
      projectUuid,
      name: `New ${viewType}`,
      viewType,
      config: EMPTY_VIEW_CONFIG,
    });
    navigate(hrefFor(created));
  }

  async function handleDuplicate(v: SavedView) {
    const copy = await duplicate.mutateAsync(v.uuid);
    navigate(hrefFor(copy));
  }

  async function handleDelete(v: SavedView) {
    await remove.mutateAsync(v.uuid);
    if (activeUuid === v.uuid && views.length > 1) {
      const next = views.find((x) => x.uuid !== v.uuid);
      if (next) navigate(hrefFor(next));
    }
  }

  function handleDrop(targetUuid: string) {
    if (!dragUuid || dragUuid === targetUuid) {
      setDragUuid(null);
      return;
    }
    const pinnedUuids = pinned.map((v) => v.uuid);
    const from = pinnedUuids.indexOf(dragUuid);
    const to = pinnedUuids.indexOf(targetUuid);
    if (from === -1 || to === -1) {
      setDragUuid(null);
      return;
    }
    const next = [...pinnedUuids];
    next.splice(from, 1);
    next.splice(to, 0, dragUuid);
    reorder.mutate({ projectUuid, orderedUuids: [...next, ...unpinned.map((v) => v.uuid)] });
    setDragUuid(null);
  }

  function actionsFor(v: SavedView) {
    return (
      <ViewActionsMenu
        view={v}
        onRename={() => setSettingsView(v)}
        onDuplicate={() => handleDuplicate(v)}
        onTogglePin={() => update.mutate({ uuid: v.uuid, isPinned: !v.isPinned })}
        onSetDefault={() => update.mutate({ uuid: v.uuid, isDefault: true })}
        onToggleVisibility={() => update.mutate({
          uuid: v.uuid,
          visibility: v.visibility === 'private' ? 'shared' : 'private',
        })}
        onDelete={() => handleDelete(v)}
      />
    );
  }

  return (
    <>
      <div
        className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-md bg-slate-100 p-0.5 dark:bg-slate-800"
        {...(visibleTabs.length > 0
          ? { role: 'tablist', 'aria-label': 'Views' }
          : {})}
      >
        {visibleTabs.map((v) => (
          <div
            key={v.uuid}
            draggable
            onDragStart={() => setDragUuid(v.uuid)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => handleDrop(v.uuid)}
            className={dragUuid === v.uuid ? 'opacity-50' : ''}
          >
            <ViewTab
              view={v}
              isActive={v.uuid === activeUuid}
              isDirty={isDirty}
              href={hrefFor(v)}
              actionsMenu={actionsFor(v)}
            />
          </div>
        ))}

        {overflowTabs.length > 0 && (
          <div className="relative" ref={overflowRef}>
            <button
              type="button"
              onClick={() => setOverflowOpen((v) => !v)}
              className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-medium text-slate-500 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
            >
              +{overflowTabs.length} more <Icon name="ChevronDown" size={11} />
            </button>
            {overflowOpen && (
              <div className="absolute right-0 top-full z-modal mt-1 max-h-72 w-56 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-800">
                {overflowTabs.map((v) => (
                  <div key={v.uuid} className="flex items-center gap-1 px-1">
                    <ViewTab
                      view={v}
                      isActive={v.uuid === activeUuid}
                      isDirty={isDirty}
                      href={hrefFor(v)}
                      actionsMenu={actionsFor(v)}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <AddViewMenu onCreate={handleCreate} disabled={create.isPending} />
      </div>

      <ViewSettingsDialog
        view={settingsView}
        open={!!settingsView}
        onOpenChange={(v) => !v && setSettingsView(null)}
        pending={update.isPending}
        onSubmit={(patch) => {
          if (!settingsView) return;
          update.mutate(
            { uuid: settingsView.uuid, ...patch },
            { onSuccess: () => setSettingsView(null) },
          );
        }}
      />
    </>
  );
}

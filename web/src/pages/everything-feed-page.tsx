import { useCallback, useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Icon } from '@/ui/atoms';
import { Button, PageSpinner } from '@/ui/primitives';
import { PageHeader } from '@/ui/layouts/page-header';

import { useAuth } from '@/core/hooks/use-auth';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useBulkRemoveTasks, useBulkUpdateTasks, useTasksForWorkspace, useUpdateTask } from '@/core/hooks/use-tasks';
import { useBulkSelection } from '@/core/hooks/use-bulk-selection';
import { useTaskFeedKeyboard } from '@/core/hooks/use-task-feed-keyboard';
import { useDebounce } from '@/core/hooks/use-debounce';
import { usePresetCountsForWorkspace } from '@/core/hooks/use-preset-counts';
import { useMeFilter } from '@/core/hooks/use-me-filter';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import {
  useCreateWorkspaceView,
  useUpdateView,
  useViewsForWorkspace,
} from '@/core/hooks/use-views';

import type { Project, Task, TaskPriority } from '@/core/types/domain';
import {
  EMPTY_VIEW_CONFIG,
  type SavedView,
  type ViewConfig,
} from '@/core/types/view';
import {
  applyPresetFilters,
  SMART_PRESETS,
  type SmartPresetId,
} from '@/core/types/smart-preset';

import { BulkActionBar, QuickFilterBar, TaskFeed } from '@/ui/composites/feed';
import { FilterBar } from '@/ui/composites/shared/filter-bar';
import { ViewChangesBanner } from '@/ui/composites/views/view-changes-banner';

const TaskDetailPanel = lazy(() =>
  import('@/ui/composites/task/task-detail-panel').then((m) => ({ default: m.TaskDetailPanel })),
);

export function EverythingFeedPage() {
  const { viewUuid } = useParams();
  const navigate = useNavigate();
  const { workspace } = useCurrentWorkspace();
  const workspaceUuid = workspace?.uuid;

  const { data: views } = useViewsForWorkspace(workspaceUuid);
  const createView = useCreateWorkspaceView();
  const updateView = useUpdateView();

  const activeView: SavedView | undefined = useMemo(() => {
    if (!views) return undefined;
    return (
      (viewUuid && views.find((v) => v.uuid === viewUuid)) ||
      views.find((v) => v.isDefault && v.visibility === 'private') ||
      views.find((v) => v.isDefault && v.visibility === 'shared') ||
      views.find((v) => v.isPinned) ||
      views[0]
    );
  }, [views, viewUuid]);

  const [localConfig, setLocalConfig] = useState<ViewConfig>(EMPTY_VIEW_CONFIG);
  useEffect(() => {
    if (activeView) setLocalConfig(activeView.config);
  }, [activeView?.uuid, activeView?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (activeView && !viewUuid && workspaceUuid) {
      navigate(`/workspace/${workspaceUuid}/feed/v/${activeView.uuid}`, { replace: true });
    }
  }, [activeView?.uuid, viewUuid, workspaceUuid]); // eslint-disable-line react-hooks/exhaustive-deps

  const isDirty = useMemo(
    () => !!activeView && JSON.stringify(localConfig) !== JSON.stringify(activeView.config),
    [localConfig, activeView?.config],
  );

  const filters = localConfig.filters;
  const debouncedSearch = useDebounce(filters.q ?? '', 300);
  const groupBy = localConfig.groupBy || 'overallStatus';

  const [activePresetId, setActivePresetId] = useState<SmartPresetId | null>(null);
  const { user } = useAuth();
  const presetDef = useMemo(
    () => SMART_PRESETS.find((p) => p.id === activePresetId),
    [activePresetId],
  );
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const baseListParams = useMemo(
    () => ({
      pageSize: 200,
      q: debouncedSearch || undefined,
      status: filters.status || undefined,
      priority: filters.priority || undefined,
      type: filters.type || undefined,
      phase: filters.phase || undefined,
      sort: localConfig.sort.field || undefined,
      order: localConfig.sort.order || undefined,
    }),
    [debouncedSearch, filters.status, filters.priority, filters.type, filters.phase, localConfig.sort.field, localConfig.sort.order],
  );

  const finalListParams = useMemo(() => {
    if (!presetDef) return baseListParams;
    return applyPresetFilters(presetDef, baseListParams, user?.uuid, todayIso);
  }, [presetDef, baseListParams, user?.uuid, todayIso]);

  const { data: tasksData, isLoading } = useTasksForWorkspace(workspaceUuid, finalListParams);
  const tasks = useMeFilter(tasksData?.items ?? []);

  const { data: presetCounts } = usePresetCountsForWorkspace(workspaceUuid);

  const pinnedViews = useMemo<SavedView[]>(
    () => (views ?? []).filter((v) => v.config.pinnedAsChip),
    [views],
  );

  const { data: projectsData } = useProjectsForWorkspace(workspaceUuid);
  const projectsById = useMemo(() => {
    const out: Record<number, Pick<Project, 'key' | 'name' | 'uuid'>> = {};
    for (const p of projectsData?.items ?? []) {
      out[p.id] = { key: p.key, name: p.name, uuid: p.uuid };
    }
    return out;
  }, [projectsData?.items]);

  const updateTask = useUpdateTask();
  const [pendingByUuid, setPendingByUuid] = useState<Record<string, 'priority' | 'dueDate' | null>>({});

  const handleChangePriority = useCallback(
    (uuid: string, next: TaskPriority) => {
      setPendingByUuid((prev) => ({ ...prev, [uuid]: 'priority' }));
      updateTask.mutate(
        { uuid, patch: { priority: next } },
        {
          onSettled: () => {
            setPendingByUuid((prev) => {
              const out = { ...prev };
              delete out[uuid];
              return out;
            });
          },
        },
      );
    },
    [updateTask],
  );

  const handleChangeDueDate = useCallback(
    (uuid: string, next: string | null) => {
      setPendingByUuid((prev) => ({ ...prev, [uuid]: 'dueDate' }));
      updateTask.mutate(
        { uuid, patch: { dueDate: next } },
        {
          onSettled: () => {
            setPendingByUuid((prev) => {
              const out = { ...prev };
              delete out[uuid];
              return out;
            });
          },
        },
      );
    },
    [updateTask],
  );

  const selection = useBulkSelection();
  const taskOrder = useMemo(() => tasks.map((t) => t.uuid), [tasks]);
  const toggleSelect = useCallback((uuid: string) => selection.toggle(uuid), [selection]);

  const bulkUpdate = useBulkUpdateTasks();
  const bulkRemove = useBulkRemoveTasks();

  const [selected, setSelected] = useState<Task | null>(null);

  const { focusedUuid } = useTaskFeedKeyboard(
    tasks,
    {
      onOpen: (t) => setSelected(t),
      onToggleSelect: (uuid) => selection.toggle(uuid),
      onSelectRange: (uuid) => selection.selectRange(uuid, taskOrder),
      onClearSelection: () => selection.clear(),
    },
    /* disabled */ !!selected,
  );

  const setConfigAndClearSelection = useCallback((next: ViewConfig) => {
    setLocalConfig(next);
    selection.clear();
  }, [selection]);

  const hasActiveFilters = !!(
    filters.q ||
    filters.status ||
    filters.priority ||
    filters.type ||
    filters.phase ||
    filters.assignee ||
    filters.meMode
  );

  if (!workspaceUuid) return <PageSpinner label="Loading workspace…" />;

  async function handleAutoCreateDefault() {
    if (!workspaceUuid) return;
    await createView.mutateAsync({
      workspaceUuid,
      name: 'Everything',
      viewType: 'list',
      config: EMPTY_VIEW_CONFIG,
      isDefault: true,
    });
  }

  return (
    <div className="flex h-full flex-col space-y-4">
      <PageHeader
        breadcrumbs={[{ label: 'Everything (Feed)' }]}
        tools={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(`/workspace/${workspaceUuid}`)}
            aria-label="Back to classic Everything"
            title="Back to classic"
          >
            <Icon name="ArrowLeft" size="sm" />
            <span className="hidden sm:inline">Back to classic</span>
          </Button>
        }
      />

      {!views ? (
        <PageSpinner label="Loading views…" />
      ) : views.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-20 text-slate-500 dark:text-slate-400">
          <Icon name="Globe" size="xl" />
          <p className="text-sm">No workspace views yet.</p>
          <Button size="sm" onClick={handleAutoCreateDefault} disabled={createView.isPending}>
            Create default "Everything" view
          </Button>
        </div>
      ) : (
        <>
          <QuickFilterBar
            activePresetId={activePresetId}
            onPresetChange={setActivePresetId}
            counts={presetCounts}
            pinnedViews={pinnedViews}
            activeViewUuid={activeView?.uuid}
            onPinnedViewClick={(view) => {
              setActivePresetId(null);
              if (view.uuid !== activeView?.uuid) {
                navigate(`/workspace/${workspaceUuid}/feed/v/${view.uuid}`);
              }
            }}
          />
          <FilterBar config={localConfig} onChange={setConfigAndClearSelection} />
          {isDirty && activeView && (
            <ViewChangesBanner
              onSave={() => updateView.mutate({ uuid: activeView.uuid, config: localConfig })}
              onSaveAsNew={async () => {
                if (!workspaceUuid) return;
                const created = await createView.mutateAsync({
                  workspaceUuid,
                  name: `${activeView.name} copy`,
                  viewType: 'list',
                  config: localConfig,
                  visibility: 'private',
                });
                navigate(`/workspace/${workspaceUuid}/feed/v/${created.uuid}`);
              }}
              onReset={() => setLocalConfig(activeView.config)}
              saving={updateView.isPending || createView.isPending}
            />
          )}

          {isLoading ? (
            <PageSpinner label="Loading tasks…" />
          ) : (
            <TaskFeed
              tasks={tasks}
              projectsById={projectsById}
              groupBy={groupBy}
              storageNamespace={`everything:${workspaceUuid}`}
              selectedUuids={selection.selected}
              onToggleSelect={toggleSelect}
              focusedUuid={focusedUuid}
              onOpenTask={setSelected}
              onChangePriority={handleChangePriority}
              onChangeDueDate={handleChangeDueDate}
              pendingByUuid={pendingByUuid}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={() => setConfigAndClearSelection({ ...localConfig, filters: {} })}
            />
          )}
        </>
      )}

      <BulkActionBar
        count={selection.size}
        pending={bulkUpdate.isPending || bulkRemove.isPending}
        onSetStatus={(status) =>
          bulkUpdate.mutate(
            { uuids: [...selection.selected], patch: { overallStatus: status } },
            { onSuccess: () => selection.clear() },
          )
        }
        onSetPriority={(priority) =>
          bulkUpdate.mutate(
            { uuids: [...selection.selected], patch: { priority } },
            { onSuccess: () => selection.clear() },
          )
        }
        onDelete={() => {
          if (
            window.confirm(
              `Delete ${selection.size} task${selection.size === 1 ? '' : 's'}?`,
            )
          ) {
            bulkRemove.mutate([...selection.selected], {
              onSuccess: () => selection.clear(),
            });
          }
        }}
        onClear={() => selection.clear()}
      />

      <Suspense fallback={null}>
        <TaskDetailPanel
          task={selected}
          projectKey={selected ? String(selected.projectId) : ''}
          projectUuid={undefined}
          open={!!selected}
          onOpenChange={(v) => !v && setSelected(null)}
        />
      </Suspense>
    </div>
  );
}

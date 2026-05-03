import { useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Icon } from '@/ui/atoms';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useTasksForWorkspace, useMoveTask, useUpdateTask } from '@/core/hooks/use-tasks';
import { useMeFilter } from '@/core/hooks/use-me-filter';
import {
  useCreateWorkspaceView,
  useUpdateView,
  useViewsForWorkspace,
} from '@/core/hooks/use-views';
import { useDebounce } from '@/core/hooks/use-debounce';
import { TaskTable } from '@/ui/composites/list/task-table';
import { TaskMobileList } from '@/ui/composites/list/task-mobile-list';
import { FilterBar } from '@/ui/composites/shared/filter-bar';
const TaskDetailPanel = lazy(() => import('@/ui/composites/task/task-detail-panel').then(m => ({ default: m.TaskDetailPanel })));
import { PageHeader } from '@/ui/layouts/page-header';
import { Button, PageSpinner } from '@/ui/primitives';
import type { Task } from '@/core/types/domain';
import { EMPTY_VIEW_CONFIG, type SavedView, type ViewConfig } from '@/core/types/view';
import { ViewChangesBanner } from '@/ui/composites/views/view-changes-banner';

/**
 * Workspace-level "Everything" page. Flat list view that spans every project
 * in the current workspace, driven by workspace-scoped SavedView rows. Keeps
 * the same filter + dirty-banner affordances as the project list view.
 */
export function EverythingPage() {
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
      navigate(`/workspace/${workspaceUuid}/v/${activeView.uuid}`, { replace: true });
    }
  }, [activeView?.uuid, viewUuid, workspaceUuid]); // eslint-disable-line react-hooks/exhaustive-deps

  const isDirty = useMemo(
    () => !!activeView && JSON.stringify(localConfig) !== JSON.stringify(activeView.config),
    [localConfig, activeView?.config],
  );

  const filters = localConfig.filters;
  const debouncedSearch = useDebounce(filters.q ?? '', 300);
  const { data: tasksData, isLoading } = useTasksForWorkspace(workspaceUuid, {
    pageSize: 100,
    q: debouncedSearch || undefined,
    status: filters.status || undefined,
    priority: filters.priority || undefined,
    type: filters.type || undefined,
    phase: filters.phase || undefined,
    sort: localConfig.sort.field || undefined,
    order: localConfig.sort.order || undefined,
  });
  const tasks = useMeFilter(tasksData?.items ?? []);

  const moveTask = useMoveTask();
  const updateTask = useUpdateTask();
  // Workspace-scope drag: reorder/reparent within a single project is still
  // the common case, so wire the usual handlers. Cross-project drag is out
  // of scope in v1 — the backend move will reject mismatched parents at a
  // later stage; here we just call through.
  const dndEnabled = !localConfig.sort.field || localConfig.sort.field === 'position';

  const [selected, setSelected] = useState<Task | null>(null);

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
        breadcrumbs={[{ label: 'Everything' }]}
        tools={
          workspaceUuid ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate(`/workspace/${workspaceUuid}/feed`)}
              aria-label="Try the new feed layout"
              title="Try the new feed layout"
              data-cy="try-feed-layout"
            >
              <Icon name="Sparkles" size="sm" />
              <span className="hidden sm:inline">Try new layout</span>
            </Button>
          ) : undefined
        }
      />

      {!views ? (
        <PageSpinner label="Loading views…" />
      ) : views.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-20 text-slate-500 dark:text-slate-400">
          <Icon name="Globe" size={28} />
          <p className="text-sm">No workspace views yet.</p>
          <button
            onClick={handleAutoCreateDefault}
            disabled={createView.isPending}
            className="inline-flex h-8 items-center gap-1 rounded bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            Create default "Everything" view
          </button>
        </div>
      ) : (
        <>
          <FilterBar config={localConfig} onChange={setLocalConfig} />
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
                navigate(`/workspace/${workspaceUuid}/v/${created.uuid}`);
              }}
              onReset={() => setLocalConfig(activeView.config)}
              saving={updateView.isPending || createView.isPending}
            />
          )}

          {isLoading ? (
            <PageSpinner label="Loading tasks…" />
          ) : (
            <>
              <div className="hidden md:block">
                <TaskTable
                  tasks={tasks}
                  projectKey=""
                  onRowClick={setSelected}
                  groupBy={localConfig.groupBy || undefined}
                  density="comfortable"
                  dndEnabled={dndEnabled}
                  onDropReorder={(dragged, target, where) => {
                    const payload = where === 'before' ? { afterUuid: target } : { beforeUuid: target };
                    moveTask.mutate({ uuid: dragged, ...payload });
                  }}
                  onDropNest={(dragged, parent) => moveTask.mutate({ uuid: dragged, parentTaskUuid: parent })}
                  onDropUnparent={(dragged) => moveTask.mutate({ uuid: dragged, parentTaskUuid: null })}
                  onDropGroup={(dragged, field, value) => {
                    const patch: Record<string, unknown> = {};
                    if (field === 'overallStatus') patch.overallStatus = value || null;
                    else if (field === 'priority') patch.priority = value || null;
                    else if (field === 'type') patch.type = value || null;
                    else if (field === 'assignee') patch.assigneeUuid = value || null;
                    else return;
                    updateTask.mutate({ uuid: dragged, patch: patch as Parameters<typeof updateTask.mutate>[0]['patch'] });
                  }}
                />
              </div>
              <div className="md:hidden">
                <TaskMobileList tasks={tasks} projectKey="" onRowClick={setSelected} />
              </div>
            </>
          )}
        </>
      )}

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

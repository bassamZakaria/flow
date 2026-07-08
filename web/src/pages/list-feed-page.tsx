import { useCallback, useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Icon } from '@/ui/atoms';
import { Button, PageSpinner, SkeletonTable } from '@/ui/primitives';
import { exportTasksAsCsv } from '@/core/utils/csv-export';
import { PageHeader } from '@/ui/layouts/page-header';

import { useProject } from '@/core/hooks/use-projects';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import { useAuth } from '@/core/hooks/use-auth';
import { useWorkspacePermissions } from '@/core/hooks/use-permissions';
import { useBulkRemoveTasks, useBulkUpdateTasks, useTasksForProject, useUpdateTask } from '@/core/hooks/use-tasks';
import { useBulkSelection } from '@/core/hooks/use-bulk-selection';
import { useTaskFeedKeyboard } from '@/core/hooks/use-task-feed-keyboard';
import { useDebounce } from '@/core/hooks/use-debounce';
import { usePresetCountsForProject } from '@/core/hooks/use-preset-counts';
import {
  useActiveView,
  useCreateView,
  useUpdateView,
  useViewsForProject,
} from '@/core/hooks/use-views';
import { useRecents } from '@/core/hooks/use-recents';
import { useTaskNavigation } from '@/core/hooks/use-task-navigation';

import { PermissionKey } from '@/core/types/permission';
import type { Task, TaskPriority } from '@/core/types/domain';
import { EMPTY_VIEW_CONFIG, type ViewConfig, type SavedView } from '@/core/types/view';
import {
  applyPresetFilters,
  SMART_PRESETS,
  type SmartPresetId,
} from '@/core/types/smart-preset';
import { sortTasksBy } from '@/core/utils/task-sort';

import { BulkActionBar, QuickFilterBar, TaskFeed } from '@/ui/composites/feed';
import { ProjectViewSwitcher } from '@/ui/composites/shared/project-view-switcher';
import { FilterBar } from '@/ui/composites/shared/filter-bar';
import { ViewTabBar } from '@/ui/composites/views/view-tab-bar';
import { ViewChangesBanner } from '@/ui/composites/views/view-changes-banner';
import { CreateTaskDialog } from '@/ui/composites/task/create-task-dialog';
import { ManageAccessDialog } from '@/ui/settings/manage-access-dialog';
import { ProjectMigrationBanner } from '@/ui/composites/workflow/project-migration-banner';
import { ProjectWorkflowSettingsDialog } from '@/ui/composites/workflow/project-workflow-settings-dialog';
import { ProjectActionsMenu } from '@/ui/composites/project/project-actions-menu';

const TaskDetailPanel = lazy(() =>
  import('@/ui/composites/task/task-detail-panel').then((m) => ({ default: m.TaskDetailPanel })),
);

export function ListFeedPage() {
  const { projectUuid, viewUuid } = useParams();
  const navigate = useNavigate();
  const { data: project } = useProject(projectUuid);

  const { data: allViews } = useViewsForProject(projectUuid);
  const { view: activeView, views } = useActiveView(projectUuid, viewUuid);
  const createView = useCreateView();
  const updateView = useUpdateView();

  const [localConfig, setLocalConfig] = useState<ViewConfig>(EMPTY_VIEW_CONFIG);
  useEffect(() => {
    if (activeView) setLocalConfig(activeView.config);
  }, [activeView?.uuid, activeView?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (activeView && !viewUuid && projectUuid) {
      navigate(`/list/${projectUuid}/v/${activeView.uuid}`, { replace: true });
    }
  }, [activeView?.uuid, viewUuid, projectUuid]); // eslint-disable-line react-hooks/exhaustive-deps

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
      page: 1,
      pageSize: 200,
      q: debouncedSearch || undefined,
      status: filters.status || undefined,
      priority: filters.priority || undefined,
      type: filters.type || undefined,
      phase: filters.phase || undefined,
      assigneeUuid: filters.assignee || undefined,
      sort: localConfig.sort.field || undefined,
      order: localConfig.sort.order || undefined,
      topLevelOnly: debouncedSearch ? undefined : true,
    }),
    [debouncedSearch, filters.status, filters.priority, filters.type, filters.phase, filters.assignee, localConfig.sort.field, localConfig.sort.order],
  );

  const finalListParams = useMemo(() => {
    if (!presetDef) return baseListParams;
    return applyPresetFilters(presetDef, baseListParams, user?.uuid, todayIso);
  }, [presetDef, baseListParams, user?.uuid, todayIso]);

  const { data: tasksData, isLoading: tasksLoading } = useTasksForProject(
    projectUuid,
    finalListParams,
  );

  const { data: presetCounts } = usePresetCountsForProject(projectUuid);

  const pinnedViews = useMemo<SavedView[]>(
    () => (views ?? []).filter((v) => v.config.pinnedAsChip),
    [views],
  );

  const rawTasks = tasksData?.items ?? [];
  const tasks = useMemo(
    () => sortTasksBy(rawTasks, localConfig.sort.field, localConfig.sort.order),
    [rawTasks, localConfig.sort.field, localConfig.sort.order],
  );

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
  const [showCreate, setShowCreate] = useState(false);
  const [manageAccessOpen, setManageAccessOpen] = useState(false);
  const [workflowSettingsOpen, setWorkflowSettingsOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  const { workspace } = useCurrentWorkspace();
  const { data: wsMembers } = useWorkspaceMembers(workspace?.uuid);
  const currentMember = wsMembers?.find((m) => m.user?.uuid === user?.uuid);
  const { can } = useWorkspacePermissions(workspace?.uuid, currentMember?.role);
  const canEditProjectSettings = can(PermissionKey.SettingsEdit);
  const taskParam = searchParams.get('task');

  useEffect(() => {
    if (!taskParam) return;
    if (selected?.uuid === taskParam) return;
    const t = tasks.find((x) => x.uuid === taskParam);
    if (t) setSelected(t);
  }, [taskParam, tasks, selected?.uuid]);

  function openTask(t: Task) {
    setSelected(t);
    if (searchParams.get('task') !== t.uuid) {
      searchParams.set('task', t.uuid);
      setSearchParams(searchParams, { replace: true });
    }
  }

  function closeTask() {
    setSelected(null);
    if (searchParams.has('task')) {
      searchParams.delete('task');
      setSearchParams(searchParams, { replace: true });
    }
  }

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

  const { addRecent } = useRecents();
  const pagePath = `/list/${projectUuid}`;

  useEffect(() => {
    if (project) addRecent(`${project.name} / List`, pagePath);
  }, [project?.uuid]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!project || !allViews) return <PageSpinner label="Loading list…" />;

  return (
    <div className="flex h-full flex-col space-y-4">
      <PageHeader
        breadcrumbs={[
          { label: 'Spaces', href: '/spaces' },
          { label: project.key, href: `/list/${project.uuid}` },
          { label: 'List' },
        ]}
        favorite={{ path: pagePath, label: `${project.name} / List` }}
        viewSwitcher={
          <div className="flex flex-wrap items-center gap-2">
            {projectUuid && <ProjectViewSwitcher projectUuid={projectUuid} />}
            {projectUuid && views && (
              <ViewTabBar
                projectUuid={projectUuid}
                views={views}
                activeUuid={activeView?.uuid}
                isDirty={isDirty}
              />
            )}
          </div>
        }
        tools={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => exportTasksAsCsv(`${project.key}-list`, tasks, project.key)}
              disabled={tasks.length === 0}
              aria-label="Export visible tasks as CSV"
              title="Export visible tasks as CSV"
            >
              <Icon name="Download" size="sm" />
              <span className="hidden sm:inline">Export CSV</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setManageAccessOpen(true)}
              aria-label="Manage access"
              title="Manage access"
            >
              <Icon name="Settings" size="sm" />
              <span className="hidden sm:inline">Access</span>
            </Button>
            {canEditProjectSettings && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setWorkflowSettingsOpen(true)}
                aria-label="Project workflow"
                title="Project workflow"
              >
                <Icon name="GitBranch" size="sm" />
                <span className="hidden sm:inline">Workflow</span>
              </Button>
            )}
          </>
        }
        primaryAction={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              data-cy="new-task-button"
              onClick={() => setShowCreate(true)}
            >
              <Icon name="Plus" size="sm" /> New task
            </Button>
            <ProjectActionsMenu project={project} />
          </div>
        }
      />

      {projectUuid && <ProjectMigrationBanner projectUuid={projectUuid} />}
      <QuickFilterBar
        activePresetId={activePresetId}
        onPresetChange={setActivePresetId}
        counts={presetCounts}
        pinnedViews={pinnedViews}
        activeViewUuid={activeView?.uuid}
        onPinnedViewClick={(view) => {
          setActivePresetId(null);
          if (view.uuid !== activeView?.uuid) {
            navigate(`/list/${projectUuid}/v/${view.uuid}`);
          }
        }}
      />
      <FilterBar config={localConfig} onChange={setConfigAndClearSelection} />
      {isDirty && (
        <ViewChangesBanner
          onSave={() =>
            activeView && updateView.mutate({ uuid: activeView.uuid, config: localConfig })
          }
          onSaveAsNew={async () => {
            if (!projectUuid) return;
            const created = await createView.mutateAsync({
              projectUuid,
              name: `${activeView?.name ?? 'View'} copy`,
              viewType: 'list',
              config: localConfig,
              visibility: 'private',
            });
            navigate(`/list/${projectUuid}/v/${created.uuid}`);
          }}
          onReset={() => activeView && setLocalConfig(activeView.config)}
          saving={updateView.isPending || createView.isPending}
        />
      )}

      {tasksLoading ? (
        <SkeletonTable rows={8} />
      ) : (
        <TaskFeed
          tasks={tasks}
          projectKeyFallback={project.key}
          groupBy={groupBy}
          storageNamespace={`list:${projectUuid}`}
          selectedUuids={selection.selected}
          onToggleSelect={toggleSelect}
          focusedUuid={focusedUuid}
          onOpenTask={openTask}
          onChangePriority={handleChangePriority}
          onChangeDueDate={handleChangeDueDate}
          pendingByUuid={pendingByUuid}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={() =>
            setConfigAndClearSelection({ ...localConfig, filters: {} })
          }
          onCreateTask={() => setShowCreate(true)}
          onCreateInLane={() => setShowCreate(true)}
        />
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

      <TaskDetailPanelWithNav
        tasks={tasks}
        selected={selected}
        project={project}
        onClose={closeTask}
        onSelect={openTask}
      />
      <CreateTaskDialog
        projectUuid={project.uuid}
        open={showCreate}
        onOpenChange={setShowCreate}
      />
      <ManageAccessDialog
        open={manageAccessOpen}
        onOpenChange={setManageAccessOpen}
        resourceType="Project"
        resourceUuid={project.uuid}
        resourceName={project.name}
        canEdit={canEditProjectSettings}
      />
      <ProjectWorkflowSettingsDialog
        open={workflowSettingsOpen}
        onClose={() => setWorkflowSettingsOpen(false)}
        projectUuid={project.uuid}
      />
    </div>
  );
}

interface TaskDetailPanelWithNavProps {
  tasks: Task[];
  selected: Task | null;
  project: { key: string; uuid: string };
  onClose: () => void;
  onSelect: (task: Task) => void;
}

function TaskDetailPanelWithNav({
  tasks,
  selected,
  project,
  onClose,
  onSelect,
}: TaskDetailPanelWithNavProps) {
  const { navigate } = useTaskNavigation(tasks, selected?.uuid);
  const handleNavigate = (direction: 'prev' | 'next') => {
    const targetUuid = navigate(direction);
    if (!targetUuid) return;
    const t = tasks.find((x) => x.uuid === targetUuid);
    if (t) onSelect(t);
  };
  return (
    <Suspense fallback={null}>
      <TaskDetailPanel
        task={selected}
        projectKey={project.key}
        projectUuid={project.uuid}
        open={!!selected}
        onOpenChange={(v) => {
          if (!v) onClose();
        }}
        onNavigate={tasks.length > 1 ? handleNavigate : undefined}
      />
    </Suspense>
  );
}

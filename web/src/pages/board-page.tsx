import { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '@/ui/atoms';
import { useProject } from '@/core/hooks/use-projects';
import { useBoardsForProject, useBoard } from '@/core/hooks/use-boards';
import { useTasksForProject } from '@/core/hooks/use-tasks';
import { useRecents } from '@/core/hooks/use-recents';
import { useDebounce } from '@/core/hooks/use-debounce';
import { useActiveView, useCreateView, useUpdateView, useViewsForProject } from '@/core/hooks/use-views';
import { KanbanBoard } from '@/ui/composites/board/kanban-board';
const TaskDetailPanel = lazy(() => import('@/ui/composites/task/task-detail-panel').then(m => ({ default: m.TaskDetailPanel })));
import { CreateTaskDialog } from '@/ui/composites/task/create-task-dialog';
import { FilterBar } from '@/ui/composites/shared/filter-bar';
import { ViewTabBar } from '@/ui/composites/views/view-tab-bar';
import { ProjectViewSwitcher } from '@/ui/composites/shared/project-view-switcher';
import { ViewChangesBanner } from '@/ui/composites/views/view-changes-banner';
import { Button, EmptyState, SkeletonBoard } from '@/ui/primitives';
import { exportTasksAsCsv } from '@/core/utils/csv-export';
import { Task } from '@/core/types/domain';
import { EMPTY_VIEW_CONFIG, type ViewConfig } from '@/core/types/view';
import { PageHeader } from '@/ui/layouts/page-header';
import { ProjectMigrationBanner } from '@/ui/composites/workflow/project-migration-banner';
import { ProjectActionsMenu } from '@/ui/composites/project/project-actions-menu';
import { ProjectWorkflowSettingsDialog } from '@/ui/composites/workflow/project-workflow-settings-dialog';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useAuth } from '@/core/hooks/use-auth';
import { useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import { useWorkspacePermissions } from '@/core/hooks/use-permissions';
import { PermissionKey } from '@/core/types/permission';

export function BoardPage() {
  const { projectUuid, viewUuid } = useParams();
  const navigate = useNavigate();
  const { data: project } = useProject(projectUuid);
  const [workflowSettingsOpen, setWorkflowSettingsOpen] = useState(false);
  const { workspace } = useCurrentWorkspace();
  const { user } = useAuth();
  const { data: wsMembers } = useWorkspaceMembers(workspace?.uuid);
  const currentMember = wsMembers?.find((m) => m.user?.uuid === user?.uuid);
  const { can } = useWorkspacePermissions(workspace?.uuid, currentMember?.role);
  const canEditProjectSettings = can(PermissionKey.SettingsEdit);
  const { data: boards } = useBoardsForProject(projectUuid);
  const defaultBoard = boards?.find((b) => b.isDefault) ?? boards?.[0];
  const { data: board } = useBoard(defaultBoard?.uuid);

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
      navigate(`/board/${projectUuid}/v/${activeView.uuid}`, { replace: true });
    }
  }, [activeView?.uuid, viewUuid, projectUuid]); // eslint-disable-line react-hooks/exhaustive-deps

  const isDirty = useMemo(
    () => !!activeView && JSON.stringify(localConfig) !== JSON.stringify(activeView.config),
    [localConfig, activeView?.config],
  );

  const debouncedSearch = useDebounce(localConfig.filters.q ?? '', 300);
  const { data: tasksData, isLoading: tasksLoading } = useTasksForProject(projectUuid, {
    boardUuid: defaultBoard?.uuid,
    pageSize: 100,
    q: debouncedSearch || undefined,
    status: localConfig.filters.status || undefined,
    priority: localConfig.filters.priority || undefined,
    type: localConfig.filters.type || undefined,
    phase: localConfig.filters.phase || undefined,
    assigneeUuid: localConfig.filters.assignee || undefined,
  });
  const tasks = tasksData?.items ?? [];

  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const taskParam = searchParams.get('task');

  useEffect(() => {
    if (!taskParam) return;
    if (selectedTask?.uuid === taskParam) return;
    const t = tasks.find((x) => x.uuid === taskParam);
    if (t) setSelectedTask(t);
  }, [taskParam, tasks, selectedTask?.uuid]);

  function openTask(t: Task) {
    setSelectedTask(t);
    if (searchParams.get('task') !== t.uuid) {
      searchParams.set('task', t.uuid);
      setSearchParams(searchParams, { replace: true });
    }
  }

  function closeTask() {
    setSelectedTask(null);
    if (searchParams.has('task')) {
      searchParams.delete('task');
      setSearchParams(searchParams, { replace: true });
    }
  }

  const { addRecent } = useRecents();
  const pagePath = `/board/${projectUuid}`;

  useEffect(() => {
    if (project) addRecent(`${project.name} / Board`, pagePath);
  }, [project?.uuid]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!project || !board || !allViews) {
    return (
      <div className="flex h-full flex-col">
        <div className="mt-3 flex-1 overflow-hidden">
          <SkeletonBoard />
        </div>
      </div>
    );
  }

  const showEmpty = !tasksLoading && tasks.length === 0;

  function handleSave() {
    if (!activeView) return;
    updateView.mutate({ uuid: activeView.uuid, config: localConfig });
  }

  async function handleSaveAsNew() {
    if (!projectUuid) return;
    const created = await createView.mutateAsync({
      projectUuid,
      name: `${activeView?.name ?? 'View'} copy`,
      viewType: 'board',
      config: localConfig,
      visibility: 'private',
    });
    navigate(`/board/${projectUuid}/v/${created.uuid}`);
  }

  function handleReset() {
    if (activeView) setLocalConfig(activeView.config);
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        breadcrumbs={[
          { label: 'Spaces', href: '/spaces' },
          { label: project.key, href: `/board/${project.uuid}` },
          { label: 'Board' },
        ]}
        favorite={{ path: pagePath, label: `${project.name} / Board` }}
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
          <Button
            variant="ghost"
            size="sm"
            onClick={() => exportTasksAsCsv(`${project.key}-board`, tasks, project.key)}
            disabled={tasks.length === 0}
            aria-label="Export visible tasks as CSV"
            title="Export visible tasks as CSV"
          >
            <Icon name="Download" size="sm" /> <span className="hidden sm:inline">Export CSV</span>
          </Button>
        }
        primaryAction={
          <div className="flex items-center gap-2">
            {canEditProjectSettings && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setWorkflowSettingsOpen(true)}
                aria-label="Project workflow"
                title="Project workflow"
              >
                <Icon name="GitBranch" size="sm" /> <span className="hidden sm:inline">Workflow</span>
              </Button>
            )}
            <Button size="sm" data-cy="new-task-button" onClick={() => setShowCreate(true)}>
              <Icon name="Plus" size="sm" /> New task
            </Button>
            <ProjectActionsMenu project={project} />
          </div>
        }
      />

      {projectUuid && <ProjectMigrationBanner projectUuid={projectUuid} />}
      <FilterBar config={localConfig} onChange={setLocalConfig} />
      {isDirty && (
        <ViewChangesBanner
          onSave={handleSave}
          onSaveAsNew={handleSaveAsNew}
          onReset={handleReset}
          saving={updateView.isPending || createView.isPending}
        />
      )}

      <div className="mt-3 flex-1 overflow-hidden">
        {tasksLoading ? (
          <SkeletonBoard columns={Math.max(2, board.columns?.length ?? 4)} />
        ) : showEmpty ? (
          <div className="mx-auto max-w-xl pt-8">
            <EmptyState
              icon="Kanban"
              title="No tasks on this board yet"
              description="Drag-and-drop work into columns to start tracking progress. Press N or use the New task button to create your first one."
              action={
                <Button size="sm" onClick={() => setShowCreate(true)}>
                  <Icon name="Plus" size="sm" /> New task
                </Button>
              }
            />
          </div>
        ) : (
          <KanbanBoard
            board={board}
            tasks={tasks}
            projectKey={project.key}
            projectUuid={project.uuid}
            onTaskClick={openTask}
          />
        )}
      </div>

      <Suspense fallback={null}>
        <TaskDetailPanel
          task={selectedTask}
          projectKey={project.key}
          projectUuid={project.uuid}
          open={!!selectedTask}
          onOpenChange={(v) => { if (!v) closeTask(); }}
        />
      </Suspense>
      <CreateTaskDialog
        projectUuid={project.uuid}
        open={showCreate}
        onOpenChange={setShowCreate}
      />
      <ProjectWorkflowSettingsDialog
        open={workflowSettingsOpen}
        onClose={() => setWorkflowSettingsOpen(false)}
        projectUuid={project.uuid}
      />
    </div>
  );
}

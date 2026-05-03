import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '@/ui/atoms';
import { useProject } from '@/core/hooks/use-projects';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import { useAuth } from '@/core/hooks/use-auth';
import { useWorkspacePermissions } from '@/core/hooks/use-permissions';
import { PermissionKey } from '@/core/types/permission';
import { ManageAccessDialog } from '@/ui/settings/manage-access-dialog';
import { useMoveTask, useTasksForProject, useUpdateTask } from '@/core/hooks/use-tasks';
import { useTaskNavigation } from '@/core/hooks/use-task-navigation';
import { useRecents } from '@/core/hooks/use-recents';
import { useDebounce } from '@/core/hooks/use-debounce';
import { useActiveView, useCreateView, useUpdateView, useViewsForProject } from '@/core/hooks/use-views';
import { TaskTable } from '@/ui/composites/list/task-table';
import { TaskMobileList } from '@/ui/composites/list/task-mobile-list';
import { ProjectViewSwitcher } from '@/ui/composites/shared/project-view-switcher';
import { useMeFilter } from '@/core/hooks/use-me-filter';
const TaskDetailPanel = lazy(() => import('@/ui/composites/task/task-detail-panel').then(m => ({ default: m.TaskDetailPanel })));
import { CreateTaskDialog } from '@/ui/composites/task/create-task-dialog';
import { FilterBar } from '@/ui/composites/shared/filter-bar';
import { ViewTabBar } from '@/ui/composites/views/view-tab-bar';
import { ViewChangesBanner } from '@/ui/composites/views/view-changes-banner';
import { PageHeader } from '@/ui/layouts/page-header';
import { Pagination, Button, PageSpinner, Spinner, SkeletonTable } from '@/ui/primitives';
import { Task } from '@/core/types/domain';
import { EMPTY_VIEW_CONFIG, type ViewConfig } from '@/core/types/view';
import { tasksApi, ListTasksParams } from '@/core/api/endpoints/tasks.api';
import { sortTasksBy } from '@/core/utils/task-sort';
import { useToast } from '@/ui/composites/shared/toast';
import { ProjectMigrationBanner } from '@/ui/composites/workflow/project-migration-banner';
import { ProjectWorkflowSettingsDialog } from '@/ui/composites/workflow/project-workflow-settings-dialog';

function tasksToCsv(tasks: Task[], projectKey: string): string {
  const headers = ['Key', 'Title', 'Type', 'Status', 'Priority', 'Assignee', 'Estimate (hrs)', 'Due Date', 'Start Date', 'Description'];
  const rows = tasks.map(t => [
    `${projectKey}-${t.taskNumber}`,
    `"${(t.title || '').replace(/"/g, '""')}"`,
    t.type,
    t.overallStatus,
    t.priority,
    t.assignee ? `${t.assignee.firstName} ${t.assignee.lastName}` : '',
    t.estimatedTotalMinutes ? (t.estimatedTotalMinutes / 60).toFixed(1) : '',
    t.dueDate ? new Date(t.dueDate).toISOString().slice(0, 10) : '',
    t.startDate ? new Date(t.startDate).toISOString().slice(0, 10) : '',
    `"${(t.description || '').replace(/"/g, '""').replace(/\n/g, ' ')}"`,
  ]);
  return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
}

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const EXPORT_PAGE_SIZE = 200;

async function fetchAllFilteredTasks(
  projectUuid: string,
  filterParams: ListTasksParams,
  onProgress?: (loaded: number, total: number) => void,
): Promise<Task[]> {
  const all: Task[] = [];
  let page = 1;
  let total = Infinity;
  while (all.length < total) {
    const res = await tasksApi.listForProject(projectUuid, {
      ...filterParams,
      page,
      pageSize: EXPORT_PAGE_SIZE,
    });
    total = res.meta?.total ?? res.items.length;
    all.push(...res.items);
    onProgress?.(all.length, total);
    if (res.items.length < EXPORT_PAGE_SIZE) break;
    page += 1;
    if (page > 100) break;
  }
  return all;
}

export function ListPage() {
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

  const [page, setPage] = useState(1);
  const setConfigAndResetPage = useCallback((next: ViewConfig) => {
    setLocalConfig(next);
    setPage(1);
  }, []);

  const filters = localConfig.filters;
  const debouncedSearch = useDebounce(filters.q ?? '', 300);

  const { data: tasksData, isLoading: tasksLoading } = useTasksForProject(projectUuid, {
    page,
    pageSize: 25,
    q: debouncedSearch || undefined,
    status: filters.status || undefined,
    priority: filters.priority || undefined,
    type: filters.type || undefined,
    phase: filters.phase || undefined,
    sort: localConfig.sort.field || undefined,
    order: localConfig.sort.order || undefined,
    topLevelOnly: debouncedSearch ? undefined : true,
  });
  const rawTasks = tasksData?.items ?? [];
  const sortedTasks = useMemo(
    () => sortTasksBy(rawTasks, localConfig.sort.field, localConfig.sort.order),
    [rawTasks, localConfig.sort.field, localConfig.sort.order],
  );
  const tasks = useMeFilter(sortedTasks);
  const total = tasksData?.meta?.total ?? 0;

  const moveTask = useMoveTask();
  const updateTask = useUpdateTask();

  // DnD callbacks for the list. Reorder uses the existing /tasks/:uuid/move
  // with before/after UUIDs; nest adds parentTaskUuid; grouped-drop PATCHes
  // the field via the normal update endpoint so the server sort/group is
  // correct on refetch.
  const handleDropReorder = useCallback(
    (draggedUuid: string, targetUuid: string, where: 'before' | 'after') => {
      const payload = where === 'before' ? { afterUuid: targetUuid } : { beforeUuid: targetUuid };
      moveTask.mutate({ uuid: draggedUuid, ...payload });
    },
    [moveTask],
  );
  const handleDropNest = useCallback(
    (draggedUuid: string, parentUuid: string) => {
      moveTask.mutate({ uuid: draggedUuid, parentTaskUuid: parentUuid });
    },
    [moveTask],
  );
  const handleDropUnparent = useCallback(
    (draggedUuid: string) => {
      moveTask.mutate({ uuid: draggedUuid, parentTaskUuid: null });
    },
    [moveTask],
  );
  const handleDropGroup = useCallback(
    (draggedUuid: string, field: string, value: string) => {
      const patch: Record<string, unknown> = {};
      if (field === 'overallStatus') patch.overallStatus = value || null;
      else if (field === 'priority') patch.priority = value || null;
      else if (field === 'type') patch.type = value || null;
      else if (field === 'assignee') patch.assigneeUuid = value || null;
      else return;
      updateTask.mutate({ uuid: draggedUuid, patch: patch as Parameters<typeof updateTask.mutate>[0]['patch'] });
    },
    [updateTask],
  );

  // Reorder only makes sense when tasks are ordered by their manual position
  // (the default). Any other sort field would override manual drops on refetch.
  const dndEnabled = !localConfig.sort.field || localConfig.sort.field === 'position';

  const [selected, setSelected] = useState<Task | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [manageAccessOpen, setManageAccessOpen] = useState(false);
  const [workflowSettingsOpen, setWorkflowSettingsOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  const { workspace } = useCurrentWorkspace();
  const { user } = useAuth();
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
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<{ loaded: number; total: number } | null>(null);
  const { error: toastError } = useToast();

  async function handleExport() {
    if (!projectUuid || !project) return;
    setExporting(true);
    setExportProgress({ loaded: 0, total: 0 });
    try {
      const filterParams: ListTasksParams = {
        q: debouncedSearch || undefined,
        status: filters.status || undefined,
        priority: filters.priority || undefined,
        type: filters.type || undefined,
        phase: filters.phase || undefined,
        sort: localConfig.sort.field || undefined,
        order: localConfig.sort.order || undefined,
      };
      const allTasks = await fetchAllFilteredTasks(projectUuid, filterParams, (loaded, total) => {
        setExportProgress({ loaded, total });
      });
      const csv = tasksToCsv(allTasks, project.key);
      downloadCsv(csv, `${project.key}-tasks.csv`);
    } catch (err) {
      toastError(`Export failed: ${(err as Error).message ?? 'unknown error'}`);
    } finally {
      setExporting(false);
      setExportProgress(null);
    }
  }

  const TOGGLEABLE_COLUMNS = [
    { key: 'type', label: 'Type' },
    { key: 'status', label: 'Status' },
    { key: 'priority', label: 'Priority' },
    { key: 'assignee', label: 'Assignee' },
    { key: 'estimate', label: 'Estimate' },
    { key: 'tracked', label: 'Tracked' },
    { key: 'myTime', label: 'My time' },
    { key: 'due', label: 'Due Date' },
  ] as const;

  const [visibleColumns, setVisibleColumns] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem('fp-column-visibility');
      if (stored) {
        const parsed = new Set<string>(JSON.parse(stored));
        // Migrate older stored sets that don't know about the timer columns —
        // default them ON so existing users see the feature without resetting.
        if (!parsed.has('tracked') && !parsed.has('myTime')) {
          parsed.add('tracked');
          parsed.add('myTime');
        }
        return parsed;
      }
    } catch { /* ignore */ }
    // Type icon already shown next to title — hide the standalone Type column by default.
    return new Set(TOGGLEABLE_COLUMNS.map((c) => c.key).filter((k) => k !== 'type'));
  });

  const [density, setDensity] = useState<'comfortable' | 'compact'>(() => {
    return (localStorage.getItem('fp-table-density') as 'comfortable' | 'compact') || 'compact';
  });

  const [colDropdownOpen, setColDropdownOpen] = useState(false);
  const colDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!colDropdownOpen) return;
    function handleClick(e: MouseEvent) {
      if (colDropdownRef.current && !colDropdownRef.current.contains(e.target as Node)) {
        setColDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [colDropdownOpen]);

  function toggleColumn(key: string) {
    setVisibleColumns((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      localStorage.setItem('fp-column-visibility', JSON.stringify([...next]));
      return next;
    });
  }

  function toggleDensity() {
    setDensity((prev) => {
      const next = prev === 'comfortable' ? 'compact' : 'comfortable';
      localStorage.setItem('fp-table-density', next);
      return next;
    });
  }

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
              onClick={() => navigate(`/list/${project.uuid}/feed`)}
              aria-label="Try the new feed layout"
              title="Try the new feed layout"
              data-cy="try-feed-layout"
            >
              <Icon name="Sparkles" size="sm" />
              <span className="hidden sm:inline">Try new layout</span>
            </Button>
            <div className="relative" ref={colDropdownRef}>
              <Button variant="ghost" size="sm" onClick={() => setColDropdownOpen((v) => !v)}>
                <Icon name="Columns" size="sm" /> <span className="hidden sm:inline">Columns</span>
              </Button>
              {colDropdownOpen && (
                <div className="absolute right-0 top-full z-30 mt-1 min-w-[180px] rounded-lg border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">
                  {TOGGLEABLE_COLUMNS.map((c) => (
                    <label
                      key={c.key}
                      className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={visibleColumns.has(c.key)}
                        onChange={() => toggleColumn(c.key)}
                        className="h-4 w-4 rounded border-slate-300 text-brand-500 focus:ring-brand dark:border-slate-600"
                      />
                      {c.label}
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div
              role="group"
              aria-label="Row density"
              className="inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <button
                type="button"
                onClick={() => density !== 'compact' && toggleDensity()}
                aria-pressed={density === 'compact'}
                className={`rounded px-2 py-1 transition-colors ${
                  density === 'compact'
                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Compact
              </button>
              <button
                type="button"
                onClick={() => density !== 'comfortable' && toggleDensity()}
                aria-pressed={density === 'comfortable'}
                className={`rounded px-2 py-1 transition-colors ${
                  density === 'comfortable'
                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Comfortable
              </button>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setManageAccessOpen(true)}
              aria-label="Manage access"
              title="Manage access"
            >
              <Icon name="Settings" size="sm" /> <span className="hidden sm:inline">Access</span>
            </Button>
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
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExport}
              disabled={exporting}
              data-cy="export-csv-button"
              aria-label="Export all filtered tasks to CSV"
            >
              {exporting ? <Spinner size="sm" /> : <Icon name="Download" size="sm" />}
              <span className="hidden sm:inline">
                {exporting
                  ? exportProgress && exportProgress.total > 0
                    ? `Exporting ${exportProgress.loaded}/${exportProgress.total}`
                    : 'Exporting…'
                  : 'Export CSV'}
              </span>
            </Button>
          </>
        }
        primaryAction={
          <Button size="sm" data-cy="new-task-button" onClick={() => setShowCreate(true)}>
            <Icon name="Plus" size="sm" /> New task
          </Button>
        }
      />

      {projectUuid && <ProjectMigrationBanner projectUuid={projectUuid} />}
      <FilterBar config={localConfig} onChange={setConfigAndResetPage} />
      {isDirty && (
        <ViewChangesBanner
          onSave={() => activeView && updateView.mutate({ uuid: activeView.uuid, config: localConfig })}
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
        <>
          <div className="hidden md:block">
            <TaskTable
              tasks={tasks}
              projectKey={project.key}
              projectUuid={projectUuid}
              onRowClick={openTask}
              groupBy={localConfig.groupBy || undefined}
              visibleColumns={visibleColumns}
              density={density}
              dndEnabled={dndEnabled}
              onDropReorder={handleDropReorder}
              onDropNest={handleDropNest}
              onDropUnparent={handleDropUnparent}
              onDropGroup={handleDropGroup}
            />
          </div>
          <div className="md:hidden">
            <TaskMobileList tasks={tasks} projectKey={project.key} onRowClick={openTask} />
          </div>
        </>
      )}

      <Pagination page={page} pageSize={25} total={total} onPageChange={setPage} />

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

function TaskDetailPanelWithNav({ tasks, selected, project, onClose, onSelect }: TaskDetailPanelWithNavProps) {
  const { navigate, currentIndex, total } = useTaskNavigation(tasks, selected?.uuid);
  const handleNavigate = (direction: 'prev' | 'next') => {
    const targetUuid = navigate(direction);
    if (!targetUuid) return;
    const t = tasks.find((x) => x.uuid === targetUuid);
    if (t) onSelect(t);
  };
  const navHint = selected && currentIndex >= 0 ? `${currentIndex + 1} of ${total}` : undefined;
  return (
    <Suspense fallback={null}>
      <TaskDetailPanel
        task={selected}
        projectKey={project.key}
        projectUuid={project.uuid}
        open={!!selected}
        onOpenChange={(v) => { if (!v) onClose(); }}
        onNavigate={tasks.length > 1 ? handleNavigate : undefined}
        navHint={navHint}
      />
    </Suspense>
  );
}

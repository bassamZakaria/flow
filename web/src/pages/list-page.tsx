import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlignJustify, BarChart3, Calendar, Columns, Download, Plus, Star, Trello } from 'lucide-react';
import { useProject } from '@/core/hooks/use-projects';
import { useTasksForProject } from '@/core/hooks/use-tasks';
import { useRecents } from '@/core/hooks/use-recents';
import { useFavorites } from '@/core/hooks/use-favorites';
import { useFeatureFlags } from '@/core/hooks/use-feature-flags';
import { useDebounce } from '@/core/hooks/use-debounce';
import { TaskTable } from '@/ui/components/list/task-table';
import { TaskDetailPanel } from '@/ui/components/task/task-detail-panel';
import { CreateTaskDialog } from '@/ui/components/task/create-task-dialog';
import { Breadcrumbs } from '@/ui/components/shared/breadcrumbs';
import { FilterBar, FilterState, useFilterState } from '@/ui/components/shared/filter-bar';
import { Pagination } from '@/ui/components/shared/pagination';
import { Button } from '@/ui/primitives/button';
import { Task, Label } from '@/core/types/domain';
import { apiClient } from '@/core/api/client';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { PageSpinner, Spinner } from '@/ui/components/shared/spinner';
import { SkeletonTable } from '@/ui/components/shared/skeleton';
import { tasksApi, ListTasksParams } from '@/core/api/endpoints/tasks.api';
import { useToast } from '@/ui/components/shared/toast';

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
    if (page > 100) break; // safety cap
  }
  return all;
}

export function ListPage() {
  const { projectUuid } = useParams();
  const { data: project } = useProject(projectUuid);
  const { workspace: ws } = useCurrentWorkspace();
  const flags = useFeatureFlags();

  const [page, setPage] = useState(1);
  const [filters, setFiltersRaw] = useFilterState();
  const setFilters = useCallback((f: FilterState) => {
    setFiltersRaw(f);
    setPage(1);
  }, [setFiltersRaw]);

  const debouncedSearch = useDebounce(filters.q, 300);

  const { data: tasksData, isLoading: tasksLoading } = useTasksForProject(projectUuid, {
    page,
    pageSize: 25,
    q: debouncedSearch || undefined,
    status: filters.status || undefined,
    priority: filters.priority || undefined,
    type: filters.type || undefined,
    phase: filters.phase || undefined,
    labelUuid: filters.label || undefined,
    sort: filters.sort || undefined,
    order: filters.order || undefined,
    // Hide subtasks from the top level — they surface when expanding a parent row.
    // When searching, fall back to flat results so matching subtasks remain findable.
    topLevelOnly: debouncedSearch ? undefined : true,
  });
  const tasks = tasksData?.items ?? [];
  const total = tasksData?.meta?.total ?? 0;

  const { data: labels } = useQuery({
    queryKey: ['labels', ws?.uuid],
    queryFn: () => apiClient.get<Label[]>(`/workspaces/${ws!.uuid}/labels`),
    enabled: !!ws,
  });

  const [selected, setSelected] = useState<Task | null>(null);
  const [showCreate, setShowCreate] = useState(false);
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
        labelUuid: filters.label || undefined,
        sort: filters.sort || undefined,
        order: filters.order || undefined,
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
    { key: 'due', label: 'Due Date' },
  ] as const;

  const [visibleColumns, setVisibleColumns] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem('fp-column-visibility');
      if (stored) return new Set(JSON.parse(stored));
    } catch { /* ignore */ }
    return new Set(TOGGLEABLE_COLUMNS.map((c) => c.key));
  });

  const [density, setDensity] = useState<'comfortable' | 'compact'>(() => {
    return (localStorage.getItem('fp-table-density') as 'comfortable' | 'compact') || 'comfortable';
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
  const { isFavorite, addFavorite, removeFavorite } = useFavorites();
  const pagePath = `/list/${projectUuid}`;
  const fav = isFavorite(pagePath);

  useEffect(() => {
    if (project) addRecent(`${project.name} / List`, pagePath);
  }, [project?.uuid]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!project) return <PageSpinner label="Loading list…" />;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Breadcrumbs items={[
            { label: 'Projects', href: '/projects' },
            { label: project.key, href: `/list/${project.uuid}` },
            { label: 'List' },
          ]} />
          <button
            onClick={() => fav ? removeFavorite(pagePath) : addFavorite(`${project.name} / List`, pagePath)}
            className="rounded p-1 text-slate-400 hover:text-amber-500 dark:hover:text-amber-400"
            aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Star size={16} className={fav ? 'fill-amber-400 text-amber-400' : ''} />
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/board/${project.uuid}`}>
            <Button variant="secondary" size="sm"><Trello size={14} /> <span className="hidden sm:inline">Board</span></Button>
          </Link>
          {flags.ganttEnabled && (
            <Link to={`/gantt/${project.uuid}`}>
              <Button variant="ghost" size="sm"><BarChart3 size={14} /> <span className="hidden sm:inline">Gantt</span></Button>
            </Link>
          )}
          <Link to={`/calendar/${project.uuid}`}>
            <Button variant="ghost" size="sm"><Calendar size={14} /> <span className="hidden sm:inline">Calendar</span></Button>
          </Link>
          <div className="relative" ref={colDropdownRef}>
            <Button variant="ghost" size="sm" onClick={() => setColDropdownOpen((v) => !v)}>
              <Columns size={14} /> <span className="hidden sm:inline">Columns</span>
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
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleDensity}
            title={density === 'comfortable' ? 'Switch to compact' : 'Switch to comfortable'}
          >
            <AlignJustify size={14} /> <span className="hidden sm:inline">{density === 'compact' ? 'Compact' : 'Comfortable'}</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleExport}
            disabled={exporting}
            data-cy="export-csv-button"
            aria-label="Export all filtered tasks to CSV"
            className="whitespace-nowrap shrink-0"
          >
            {exporting ? <Spinner size="sm" /> : <Download size={14} />}
            <span className="hidden sm:inline">
              {exporting
                ? exportProgress && exportProgress.total > 0
                  ? `Exporting ${exportProgress.loaded}/${exportProgress.total}`
                  : 'Exporting…'
                : 'Export CSV'}
            </span>
          </Button>
          <Button size="sm" data-cy="new-task-button" onClick={() => setShowCreate(true)}>
            <Plus size={14} /> New task
          </Button>
        </div>
      </div>

      <FilterBar value={filters} onChange={setFilters} labels={labels ?? []} projectUuid={projectUuid} />

      {tasksLoading ? (
        <SkeletonTable rows={8} />
      ) : (
        <TaskTable tasks={tasks} projectKey={project.key} onRowClick={setSelected} groupBy={filters.groupBy || undefined} visibleColumns={visibleColumns} density={density} />
      )}

      <Pagination page={page} pageSize={25} total={total} onPageChange={setPage} />

      <TaskDetailPanel
        task={selected}
        projectKey={project.key}
        projectUuid={project.uuid}
        open={!!selected}
        onOpenChange={(v) => !v && setSelected(null)}
      />
      <CreateTaskDialog
        projectUuid={project.uuid}
        open={showCreate}
        onOpenChange={setShowCreate}
      />
    </div>
  );
}

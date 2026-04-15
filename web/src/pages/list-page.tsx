import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Calendar, Download, Plus, Star, Trello } from 'lucide-react';
import { useProject } from '@/core/hooks/use-projects';
import { useTasksForProject } from '@/core/hooks/use-tasks';
import { useRecents } from '@/core/hooks/use-recents';
import { useFavorites } from '@/core/hooks/use-favorites';
import { TaskTable } from '@/ui/components/list/task-table';
import { TaskDetailPanel } from '@/ui/components/task/task-detail-panel';
import { CreateTaskDialog } from '@/ui/components/task/create-task-dialog';
import { Breadcrumbs } from '@/ui/components/shared/breadcrumbs';
import { FilterBar, FilterState, useFilterState } from '@/ui/components/shared/filter-bar';
import { Pagination } from '@/ui/components/shared/pagination';
import { Button } from '@/ui/primitives/button';
import { Task, Label } from '@/core/types/domain';
import { apiClient } from '@/core/api/client';
import { useWorkspaces } from '@/core/hooks/use-workspaces';
import { PageSpinner } from '@/ui/components/shared/spinner';

function exportTasksCsv(tasks: Task[], projectKey: string) {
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
  const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${projectKey}-tasks.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function ListPage() {
  const { projectUuid } = useParams();
  const { data: project } = useProject(projectUuid);
  const { data: wsData } = useWorkspaces();
  const ws = wsData?.items?.[0];

  const [page, setPage] = useState(1);
  const [filters, setFiltersRaw] = useFilterState();
  const setFilters = useCallback((f: FilterState) => {
    setFiltersRaw(f);
    setPage(1);
  }, [setFiltersRaw]);

  const { data: tasksData } = useTasksForProject(projectUuid, {
    page,
    pageSize: 25,
    q: filters.q || undefined,
    status: filters.status || undefined,
    priority: filters.priority || undefined,
    type: filters.type || undefined,
    labelUuid: filters.label || undefined,
    sort: filters.sort || undefined,
    order: filters.order || undefined,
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
      <div className="flex items-center justify-between">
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
        <div className="flex gap-2">
          <Link to={`/board/${project.uuid}`}>
            <Button variant="secondary" size="sm"><Trello size={14} /> Board</Button>
          </Link>
          <Link to={`/gantt/${project.uuid}`}>
            <Button variant="ghost" size="sm"><BarChart3 size={14} /> Gantt</Button>
          </Link>
          <Link to={`/calendar/${project.uuid}`}>
            <Button variant="ghost" size="sm"><Calendar size={14} /> Calendar</Button>
          </Link>
          <Button variant="secondary" size="sm" onClick={() => exportTasksCsv(tasks, project.key)}>
            <Download size={14} /> Export CSV
          </Button>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus size={14} /> New task
          </Button>
        </div>
      </div>

      <FilterBar value={filters} onChange={setFilters} labels={labels ?? []} projectUuid={projectUuid} />

      <TaskTable tasks={tasks} projectKey={project.key} onRowClick={setSelected} groupBy={filters.groupBy || undefined} />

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

import { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Calendar, List, Plus, Star } from 'lucide-react';
import { useProject } from '@/core/hooks/use-projects';
import { useBoardsForProject, useBoard } from '@/core/hooks/use-boards';
import { useTasksForProject } from '@/core/hooks/use-tasks';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useRecents } from '@/core/hooks/use-recents';
import { useFavorites } from '@/core/hooks/use-favorites';
import { useFeatureFlags } from '@/core/hooks/use-feature-flags';
import { useDebounce } from '@/core/hooks/use-debounce';
import { KanbanBoard } from '@/ui/components/board/kanban-board';
import { TaskDetailPanel } from '@/ui/components/task/task-detail-panel';
import { CreateTaskDialog } from '@/ui/components/task/create-task-dialog';
import { Breadcrumbs } from '@/ui/components/shared/breadcrumbs';
import { FilterBar, useFilterState } from '@/ui/components/shared/filter-bar';
import { Button } from '@/ui/primitives/button';
import { Task, Label } from '@/core/types/domain';
import { apiClient } from '@/core/api/client';
import { PageSpinner } from '@/ui/components/shared/spinner';

export function BoardPage() {
  const { projectUuid } = useParams();
  const { data: project } = useProject(projectUuid);
  const { workspace: ws } = useCurrentWorkspace();
  const { data: boards } = useBoardsForProject(projectUuid);
  const defaultBoard = boards?.find((b) => b.isDefault) ?? boards?.[0];
  const { data: board } = useBoard(defaultBoard?.uuid);
  const flags = useFeatureFlags();

  const [filters, setFilters] = useFilterState();
  const debouncedSearch = useDebounce(filters.q, 300);
  const { data: tasksData, isLoading: tasksLoading } = useTasksForProject(projectUuid, {
    boardUuid: defaultBoard?.uuid,
    pageSize: 100,
    q: debouncedSearch || undefined,
    status: filters.status || undefined,
    priority: filters.priority || undefined,
    type: filters.type || undefined,
    phase: filters.phase || undefined,
    labelUuid: filters.label || undefined,
  });
  const tasks = tasksData?.items ?? [];

  const { data: labels } = useQuery({
    queryKey: ['labels', ws?.uuid],
    queryFn: () => apiClient.get<Label[]>(`/workspaces/${ws!.uuid}/labels`),
    enabled: !!ws,
  });

  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const { addRecent } = useRecents();
  const { isFavorite, addFavorite, removeFavorite } = useFavorites();
  const pagePath = `/board/${projectUuid}`;
  const fav = isFavorite(pagePath);

  useEffect(() => {
    if (project) addRecent(`${project.name} / Board`, pagePath);
  }, [project?.uuid]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!project || !board || tasksLoading) {
    return <PageSpinner label="Loading board…" />;
  }

  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Breadcrumbs items={[
            { label: 'Projects', href: '/projects' },
            { label: project.key, href: `/board/${project.uuid}` },
            { label: 'Board' },
          ]} />
          <button
            onClick={() => fav ? removeFavorite(pagePath) : addFavorite(`${project.name} / Board`, pagePath)}
            className="rounded p-1 text-slate-400 hover:text-amber-500 dark:hover:text-amber-400"
            aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Star size={16} className={fav ? 'fill-amber-400 text-amber-400' : ''} />
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/list/${project.uuid}`}>
            <Button variant="secondary" size="sm"><List size={14} /> <span className="hidden sm:inline">List</span></Button>
          </Link>
          {flags.ganttEnabled && (
            <Link to={`/gantt/${project.uuid}`}>
              <Button variant="ghost" size="sm"><BarChart3 size={14} /> <span className="hidden sm:inline">Gantt</span></Button>
            </Link>
          )}
          <Link to={`/calendar/${project.uuid}`}>
            <Button variant="ghost" size="sm"><Calendar size={14} /> <span className="hidden sm:inline">Calendar</span></Button>
          </Link>
          <Button size="sm" data-cy="new-task-button" onClick={() => setShowCreate(true)}>
            <Plus size={14} /> New task
          </Button>
        </div>
      </div>

      <FilterBar value={filters} onChange={setFilters} labels={labels ?? []} projectUuid={projectUuid} />

      <div className="mt-3 flex-1 overflow-hidden">
        <KanbanBoard
          board={board}
          tasks={tasks}
          projectKey={project.key}
          onTaskClick={setSelectedTask}
        />
      </div>

      <TaskDetailPanel
        task={selectedTask}
        projectKey={project.key}
        projectUuid={project.uuid}
        open={!!selectedTask}
        onOpenChange={(v) => !v && setSelectedTask(null)}
      />
      <CreateTaskDialog
        projectUuid={project.uuid}
        open={showCreate}
        onOpenChange={setShowCreate}
      />
    </div>
  );
}

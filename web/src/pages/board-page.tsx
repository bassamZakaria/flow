import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useProject } from '@/core/hooks/use-projects';
import { useBoardsForProject, useBoard } from '@/core/hooks/use-boards';
import { useTasksForProject } from '@/core/hooks/use-tasks';
import { useRecents } from '@/core/hooks/use-recents';
import { useDebounce } from '@/core/hooks/use-debounce';
import { KanbanBoard } from '@/ui/components/board/kanban-board';
import { TaskDetailPanel } from '@/ui/components/task/task-detail-panel';
import { CreateTaskDialog } from '@/ui/components/task/create-task-dialog';
import { FilterBar, useFilterState } from '@/ui/components/shared/filter-bar';
import { Button } from '@/ui/primitives/button';
import { Task } from '@/core/types/domain';
import { PageSpinner } from '@/ui/components/shared/spinner';
import { PageHeader } from '@/ui/layouts/page-header';
import { ViewSwitcher } from '@/ui/layouts/view-switcher';

export function BoardPage() {
  const { projectUuid } = useParams();
  const { data: project } = useProject(projectUuid);
  const { data: boards } = useBoardsForProject(projectUuid);
  const defaultBoard = boards?.find((b) => b.isDefault) ?? boards?.[0];
  const { data: board } = useBoard(defaultBoard?.uuid);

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
  });
  const tasks = tasksData?.items ?? [];

  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const { addRecent } = useRecents();
  const pagePath = `/board/${projectUuid}`;

  useEffect(() => {
    if (project) addRecent(`${project.name} / Board`, pagePath);
  }, [project?.uuid]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!project || !board || tasksLoading) {
    return <PageSpinner label="Loading board…" />;
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        breadcrumbs={[
          { label: 'Projects', href: '/projects' },
          { label: project.key, href: `/board/${project.uuid}` },
          { label: 'Board' },
        ]}
        favorite={{ path: pagePath, label: `${project.name} / Board` }}
        actions={
          <>
            <ViewSwitcher projectUuid={project.uuid} current="board" />
            <Button size="sm" data-cy="new-task-button" onClick={() => setShowCreate(true)} className="whitespace-nowrap shrink-0">
              <Plus size={14} /> New task
            </Button>
          </>
        }
      />

      <FilterBar value={filters} onChange={setFilters} projectUuid={projectUuid} />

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

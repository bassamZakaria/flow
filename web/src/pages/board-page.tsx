import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, ChevronLeft, List, Plus } from 'lucide-react';
import { useProject } from '@/core/hooks/use-projects';
import { useBoardsForProject, useBoard } from '@/core/hooks/use-boards';
import { useTasksForProject } from '@/core/hooks/use-tasks';
import { useWorkspaces } from '@/core/hooks/use-workspaces';
import { KanbanBoard } from '@/ui/components/board/kanban-board';
import { TaskDetailPanel } from '@/ui/components/task/task-detail-panel';
import { CreateTaskDialog } from '@/ui/components/task/create-task-dialog';
import { FilterBar, useFilterState } from '@/ui/components/shared/filter-bar';
import { Button } from '@/ui/primitives/button';
import { Task, Label } from '@/core/types/domain';
import { apiClient } from '@/core/api/client';

export function BoardPage() {
  const { projectUuid } = useParams();
  const { data: project } = useProject(projectUuid);
  const { data: wsData } = useWorkspaces();
  const ws = wsData?.items?.[0];
  const { data: boards } = useBoardsForProject(projectUuid);
  const defaultBoard = boards?.find((b) => b.isDefault) ?? boards?.[0];
  const { data: board } = useBoard(defaultBoard?.uuid);

  const [filters, setFilters] = useFilterState();
  const { data: tasksData } = useTasksForProject(projectUuid, {
    boardUuid: defaultBoard?.uuid,
    pageSize: 200,
    q: filters.q || undefined,
    status: filters.status || undefined,
    priority: filters.priority || undefined,
    type: filters.type || undefined,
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

  if (!project || !board) {
    return <div className="text-sm text-slate-500 dark:text-slate-400">Loading board…</div>;
  }

  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/projects">
            <Button variant="ghost" size="sm"><ChevronLeft size={16} /> Projects</Button>
          </Link>
          <div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400">{project.key}</div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-white">{project.name}</h1>
          </div>
        </div>
        <div className="flex gap-2">
          <Link to={`/list/${project.uuid}`}>
            <Button variant="secondary" size="sm"><List size={14} /> List</Button>
          </Link>
          <Link to={`/gantt/${project.uuid}`}>
            <Button variant="ghost" size="sm"><BarChart3 size={14} /> Gantt</Button>
          </Link>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus size={14} /> New task
          </Button>
        </div>
      </div>

      <FilterBar value={filters} onChange={setFilters} labels={labels ?? []} />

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

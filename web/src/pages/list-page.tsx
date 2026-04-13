import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, ChevronLeft, Plus, Trello } from 'lucide-react';
import { useProject } from '@/core/hooks/use-projects';
import { useTasksForProject } from '@/core/hooks/use-tasks';
import { TaskTable } from '@/ui/components/list/task-table';
import { TaskDetailPanel } from '@/ui/components/task/task-detail-panel';
import { CreateTaskDialog } from '@/ui/components/task/create-task-dialog';
import { FilterBar, useFilterState } from '@/ui/components/shared/filter-bar';
import { Button } from '@/ui/primitives/button';
import { Task, Label } from '@/core/types/domain';
import { apiClient } from '@/core/api/client';
import { useWorkspaces } from '@/core/hooks/use-workspaces';

export function ListPage() {
  const { projectUuid } = useParams();
  const { data: project } = useProject(projectUuid);
  const { data: wsData } = useWorkspaces();
  const ws = wsData?.items?.[0];

  const [filters, setFilters] = useFilterState();
  const { data: tasksData } = useTasksForProject(projectUuid, {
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

  const [selected, setSelected] = useState<Task | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  if (!project) return <div className="text-sm text-slate-500 dark:text-slate-400">Loading…</div>;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/projects">
            <Button variant="ghost" size="sm">
              <ChevronLeft size={16} /> Projects
            </Button>
          </Link>
          <div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400">{project.key}</div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-white">{project.name}</h1>
          </div>
        </div>
        <div className="flex gap-2">
          <Link to={`/board/${project.uuid}`}>
            <Button variant="secondary" size="sm"><Trello size={14} /> Board</Button>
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

      <TaskTable tasks={tasks} projectKey={project.key} onRowClick={setSelected} />

      <TaskDetailPanel
        task={selected}
        projectKey={project.key}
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

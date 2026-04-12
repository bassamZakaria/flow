import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, List, Plus } from 'lucide-react';
import { useProject } from '@/core/hooks/use-projects';
import { useBoardsForProject, useBoard } from '@/core/hooks/use-boards';
import { useTasksForProject } from '@/core/hooks/use-tasks';
import { KanbanBoard } from '@/ui/components/board/kanban-board';
import { TaskDetailPanel } from '@/ui/components/task/task-detail-panel';
import { CreateTaskDialog } from '@/ui/components/task/create-task-dialog';
import { Button } from '@/ui/primitives/button';
import { Task } from '@/core/types/domain';

export function BoardPage() {
  const { projectUuid } = useParams();
  const { data: project } = useProject(projectUuid);
  const { data: boards } = useBoardsForProject(projectUuid);
  const defaultBoard = boards?.find((b) => b.isDefault) ?? boards?.[0];
  const { data: board } = useBoard(defaultBoard?.uuid);
  const { data: tasksData } = useTasksForProject(projectUuid, {
    boardUuid: defaultBoard?.uuid,
    pageSize: 100,
  });
  const tasks = tasksData?.items ?? [];

  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  if (!project || !board) {
    return <div className="text-sm text-slate-500">Loading board…</div>;
  }

  return (
    <div className="flex h-full flex-col">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/projects">
            <Button variant="ghost" size="sm">
              <ChevronLeft size={16} /> Projects
            </Button>
          </Link>
          <div>
            <div className="text-xs font-mono text-slate-500">{project.key}</div>
            <h1 className="text-xl font-semibold text-slate-900">{project.name}</h1>
          </div>
        </div>
        <div className="flex gap-2">
          <Link to={`/list/${project.uuid}`}>
            <Button variant="secondary" size="sm">
              <List size={14} /> List view
            </Button>
          </Link>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus size={14} /> New task
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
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

import { useEffect, useState, lazy, Suspense } from 'react';
import { useParams } from 'react-router-dom';
import { useTasksForProject } from '@/core/hooks/use-tasks';
import { useProject } from '@/core/hooks/use-projects';
import { useMeFilter } from '@/core/hooks/use-me-filter';
import { useRecents } from '@/core/hooks/use-recents';
import { TaskMindMap } from '@/ui/composites/mindmap/task-mindmap';
const TaskDetailPanel = lazy(() => import('@/ui/composites/task/task-detail-panel').then(m => ({ default: m.TaskDetailPanel })));
import { PageHeader } from '@/ui/layouts/page-header';
import { PageSpinner } from '@/ui/primitives';
import { ProjectViewSwitcher } from '@/ui/composites/shared/project-view-switcher';
import type { Task } from '@/core/types/domain';

export function MindMapPage() {
  const { projectUuid } = useParams<{ projectUuid: string }>();
  const { data: project } = useProject(projectUuid);
  const { data: tasksData, isLoading } = useTasksForProject(projectUuid, { pageSize: 100 });
  const tasks = useMeFilter(tasksData?.items ?? []);

  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  const { addRecent } = useRecents();
  const pagePath = `/mindmap/${projectUuid}`;
  useEffect(() => {
    if (project) addRecent(`${project.name} / Mind Map`, pagePath);
  }, [project?.uuid]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!project) return <PageSpinner label="Loading mind map..." />;

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        breadcrumbs={[
          { label: 'Spaces', href: '/spaces' },
          { label: project.key, href: `/list/${project.uuid}` },
          { label: 'Mind Map' },
        ]}
        favorite={{ path: pagePath, label: `${project.name} / Mind Map` }}
        viewSwitcher={
          <div className="flex flex-wrap items-center gap-2">
            {projectUuid && <ProjectViewSwitcher projectUuid={projectUuid} />}
          </div>
        }
        subtitle={`${tasks.length} task${tasks.length !== 1 ? 's' : ''} · purple edges = subtask, blue edges = dependency`}
      />

      <div className="mt-3 flex-1 overflow-hidden rounded-lg border border-slate-200 bg-slate-50/30 dark:border-slate-700 dark:bg-slate-900/50">
        {isLoading ? (
          <div className="flex h-full items-center justify-center">
            <PageSpinner label="Loading tasks..." />
          </div>
        ) : (
          <TaskMindMap
            tasks={tasks}
            projectKey={project.key}
            onTaskClick={setSelectedTask}
          />
        )}
      </div>

      <Suspense fallback={null}>
        <TaskDetailPanel
          task={selectedTask}
          projectKey={project.key}
          projectUuid={project.uuid}
          open={!!selectedTask}
          onOpenChange={(v) => !v && setSelectedTask(null)}
        />
      </Suspense>
    </div>
  );
}

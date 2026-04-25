import { useMemo } from 'react';
import { User, CheckCircle2, Circle, PlayCircle, XCircle } from 'lucide-react';
import { Card } from '@/ui/primitives/card';
import { Badge } from '@/ui/components/shared/badge';
import { Task, TaskOverallStatus, Project } from '@/core/types/domain';
import { statusColor, humanizeStatus } from '@/core/utils/formatters';

interface MyTasksProps {
  tasks: Task[];
  projects: Project[];
  currentUserId?: number;
}

const STATUS_ORDER: TaskOverallStatus[] = [
  TaskOverallStatus.Active,
  TaskOverallStatus.Todo,
  TaskOverallStatus.Done,
  TaskOverallStatus.Cancelled,
];

const STATUS_ICONS: Record<TaskOverallStatus, typeof Circle> = {
  [TaskOverallStatus.Todo]: Circle,
  [TaskOverallStatus.Active]: PlayCircle,
  [TaskOverallStatus.Done]: CheckCircle2,
  [TaskOverallStatus.Cancelled]: XCircle,
};

function getProjectKey(task: Task, projects: Project[]): string {
  const project = projects.find((p) => p.id === task.projectId);
  return project?.key ?? '???';
}

export function MyTasks({ tasks, projects, currentUserId }: MyTasksProps) {
  const myTasks = useMemo(() => {
    if (!currentUserId) return [];
    return tasks.filter(
      (t) =>
        t.assigneeId === currentUserId ||
        t.assignees?.some((a) => a.id === currentUserId),
    );
  }, [tasks, currentUserId]);

  const grouped = useMemo(() => {
    const groups: Record<string, Task[]> = {};
    for (const status of STATUS_ORDER) {
      groups[status] = myTasks.filter((t) => t.overallStatus === status);
    }
    return groups;
  }, [myTasks]);

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
        <User size={16} className="text-brand-500" />
        My Tasks
        {myTasks.length > 0 && (
          <Badge tone="bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-400">
            {myTasks.length}
          </Badge>
        )}
      </div>

      {!currentUserId ? (
        <div className="flex h-24 items-center justify-center text-sm text-slate-400 dark:text-slate-500">
          No user available
        </div>
      ) : myTasks.length === 0 ? (
        <div className="flex h-24 items-center justify-center text-sm text-slate-400 dark:text-slate-500">
          No tasks assigned
        </div>
      ) : (
        <div className="space-y-4">
          {STATUS_ORDER.map((status) => {
            const items = grouped[status];
            if (items.length === 0) return null;
            const Icon = STATUS_ICONS[status];
            return (
              <div key={status}>
                <div className="mb-2 flex items-center gap-2">
                  <Icon size={14} className="text-slate-400 dark:text-slate-500" />
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {humanizeStatus(status)}
                  </span>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{items.length}</span>
                </div>
                <div className="space-y-1">
                  {items.slice(0, 5).map((t) => {
                    const projectKey = getProjectKey(t, projects);
                    return (
                      <div
                        key={t.uuid}
                        className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-700/50"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0 font-mono text-xs text-slate-400 dark:text-slate-500">
                            {projectKey}-{t.taskNumber}
                          </span>
                          <span className="truncate text-sm text-slate-900 dark:text-slate-100">{t.title}</span>
                        </div>
                        <Badge tone={statusColor(t.overallStatus)} className="shrink-0">
                          {humanizeStatus(t.overallStatus)}
                        </Badge>
                      </div>
                    );
                  })}
                  {items.length > 5 && (
                    <div className="px-3 text-xs text-slate-400 dark:text-slate-500">
                      +{items.length - 5} more
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

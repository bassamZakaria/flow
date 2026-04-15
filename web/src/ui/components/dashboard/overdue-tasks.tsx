import { useMemo } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '@/ui/primitives/card';
import { Badge } from '@/ui/components/shared/badge';
import { Task, Project, TaskOverallStatus } from '@/core/types/domain';

interface OverdueTasksProps {
  tasks: Task[];
  projects: Project[];
}

function daysOverdue(dueDate: string): number {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);
  return Math.floor((now.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
}

function getProjectKey(task: Task, projects: Project[]): string {
  const project = projects.find((p) => p.id === task.projectId);
  return project?.key ?? '???';
}

export function OverdueTasks({ tasks, projects }: OverdueTasksProps) {
  const overdue = useMemo(() => {
    return tasks
      .filter(
        (t) =>
          t.dueDate &&
          t.overallStatus !== TaskOverallStatus.Done &&
          t.overallStatus !== TaskOverallStatus.Cancelled &&
          daysOverdue(t.dueDate) > 0,
      )
      .sort((a, b) => daysOverdue(b.dueDate!) - daysOverdue(a.dueDate!))
      .slice(0, 10);
  }, [tasks]);

  const totalOverdue = tasks.filter(
    (t) =>
      t.dueDate &&
      t.overallStatus !== TaskOverallStatus.Done &&
      t.overallStatus !== TaskOverallStatus.Cancelled &&
      daysOverdue(t.dueDate) > 0,
  ).length;

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
          <AlertTriangle size={16} className="text-red-500" />
          Overdue Tasks
          {totalOverdue > 0 && (
            <Badge tone="bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400">{totalOverdue}</Badge>
          )}
        </div>
        {totalOverdue > 10 && (
          <Link to="/list" className="text-xs text-brand-600 hover:underline dark:text-brand-400">
            View all
          </Link>
        )}
      </div>

      {overdue.length === 0 ? (
        <div className="flex h-24 items-center justify-center text-sm text-slate-400 dark:text-slate-500">
          No overdue tasks
        </div>
      ) : (
        <div className="space-y-2">
          {overdue.map((t) => {
            const days = daysOverdue(t.dueDate!);
            const projectKey = getProjectKey(t, projects);
            return (
              <div
                key={t.uuid}
                className="flex items-center justify-between gap-2 rounded-md border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-700/50"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="shrink-0 font-mono text-xs text-slate-500 dark:text-slate-400">
                    {projectKey}-{t.taskNumber}
                  </span>
                  <span className="truncate text-sm text-slate-900 dark:text-slate-100">{t.title}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {t.assignee && (
                    <div className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-500 text-[10px] font-medium text-white" title={`${t.assignee.firstName} ${t.assignee.lastName}`}>
                      {t.assignee.firstName[0]}
                      {t.assignee.lastName[0]}
                    </div>
                  )}
                  <span className="whitespace-nowrap text-xs font-semibold text-red-600 dark:text-red-400">
                    {days}d overdue
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

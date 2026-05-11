import { useState } from 'react';
import { Icon } from '@/ui/atoms';
import { Button, EmptyState, Input, Skeleton } from '@/ui/primitives';
import type { Task } from '@/core/types/domain';
import type { CategorizedPr } from '@/core/types/github';
import { PlanRailTaskRow } from './plan-rail-task-row';
import { PlanRailPrRow } from './plan-rail-pr-row';

export interface PlanRailProps {
  tasks: Task[];
  prs: CategorizedPr[];
  tasksLoading: boolean;
  prsLoading: boolean;
  tasksError: Error | null;
  prsError: Error | null;
  prSettingsConfigured: boolean;
  taskQuery: string;
  onTaskQueryChange: (next: string) => void;
  onConnectGithubClick: () => void;
  alreadyOnPlanTaskUuids: Set<string>;
  linkedTaskByPrUrl: Map<string, string>;
  alreadyOnPlanPrUrls: Set<string>;
}

const MAX_VISIBLE_TASKS = 50;

export function PlanRail({
  tasks,
  prs,
  tasksLoading,
  prsLoading,
  tasksError,
  prsError,
  prSettingsConfigured,
  taskQuery,
  onTaskQueryChange,
  onConnectGithubClick,
  alreadyOnPlanTaskUuids,
  linkedTaskByPrUrl,
  alreadyOnPlanPrUrls,
}: PlanRailProps) {
  const [tasksOpen, setTasksOpen] = useState(true);
  const [prsOpen, setPrsOpen] = useState(true);

  const visibleTasks = tasks
    .filter((t) => !alreadyOnPlanTaskUuids.has(t.uuid))
    .slice(0, MAX_VISIBLE_TASKS);
  const visiblePrs = prs.filter((p) => !alreadyOnPlanPrUrls.has(p.pr.html_url));

  return (
    <aside
      aria-label="Plan my day"
      className="sticky top-4 flex w-80 shrink-0 flex-col gap-3 self-start"
    >
      <header className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
        <Icon name="LayoutList" size="sm" />
        Plan my day
      </header>

      <section className="overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setTasksOpen((v) => !v)}
          className="flex w-full items-center gap-2 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60"
          aria-expanded={tasksOpen}
        >
          <Icon name={tasksOpen ? 'ChevronDown' : 'ChevronRight'} size="sm" />
          My tasks
          <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">
            {visibleTasks.length}
          </span>
        </button>
        {tasksOpen && (
          <div className="space-y-2 border-t border-slate-200 p-2 dark:border-slate-700">
            <Input
              aria-label="Search my tasks"
              placeholder="Search my tasks…"
              value={taskQuery}
              onChange={(e) => onTaskQueryChange(e.target.value)}
            />
            {tasksLoading ? (
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
              </div>
            ) : tasksError ? (
              <p className="text-sm text-red-600 dark:text-red-400" role="alert">
                Couldn't load tasks. Retry shortly.
              </p>
            ) : visibleTasks.length === 0 ? (
              <EmptyState
                icon="ListTodo"
                title="No open tasks assigned to you"
              />
            ) : (
              <ul aria-label="Tasks available to add" className="flex flex-col gap-1.5">
                {visibleTasks.map((t) => (
                  <PlanRailTaskRow key={t.uuid} task={t} />
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setPrsOpen((v) => !v)}
          className="flex w-full items-center gap-2 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60"
          aria-expanded={prsOpen}
        >
          <Icon name={prsOpen ? 'ChevronDown' : 'ChevronRight'} size="sm" />
          My pull requests
          <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">
            {visiblePrs.length}
          </span>
        </button>
        {prsOpen && (
          <div className="space-y-2 border-t border-slate-200 p-2 dark:border-slate-700">
            {!prSettingsConfigured ? (
              <EmptyState
                icon="GitPullRequest"
                title="Connect GitHub"
                description="See your pull requests on Focus once you add a token and pick a repo or org."
                action={
                  <Button size="sm" variant="secondary" onClick={onConnectGithubClick}>
                    Set up GitHub
                  </Button>
                }
              />
            ) : prsLoading ? (
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
              </div>
            ) : prsError ? (
              <p className="text-sm text-red-600 dark:text-red-400" role="alert">
                Couldn't load pull requests. Retry shortly.
              </p>
            ) : visiblePrs.length === 0 ? (
              <EmptyState
                icon="CheckCircle2"
                title="No open pull requests — you're all caught up."
              />
            ) : (
              <ul aria-label="Pull requests available to add" className="flex flex-col gap-1.5">
                {visiblePrs.map((p) => (
                  <PlanRailPrRow
                    key={p.pr.html_url}
                    item={p}
                    linkedTaskUuid={linkedTaskByPrUrl.get(p.pr.html_url) ?? null}
                  />
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </aside>
  );
}

import { useState } from 'react';
import { Trash2, Undo2 } from 'lucide-react';
import { useRestoreTask, useTrash } from '@/core/hooks/use-tasks';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useProjectsForWorkspace } from '@/core/hooks/use-projects';
import { Button } from '@/ui/primitives/button';
import { Select } from '@/ui/primitives/input';
import { PageHeader } from '@/ui/layouts/page-header';
import { PageSpinner } from '@/ui/components/shared/spinner';
import { TaskTypeIcon } from '@/ui/components/shared/task-type-icon';
import { formatTaskNumber } from '@/core/utils/formatters';

function formatDeletedAt(iso?: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function TrashPage() {
  const { workspace } = useCurrentWorkspace();
  const { data: projectsData, isLoading: projectsLoading } = useProjectsForWorkspace(workspace?.uuid);
  const projects = projectsData?.items ?? [];
  const [projectUuid, setProjectUuid] = useState<string | undefined>(undefined);

  const effectiveProject = projectUuid ?? projects[0]?.uuid;
  const { data: trash, isLoading } = useTrash(effectiveProject);
  const restore = useRestoreTask();
  const project = projects.find((p) => p.uuid === effectiveProject);

  if (projectsLoading) return <PageSpinner label="Loading trash…" />;

  return (
    <div className="flex h-full flex-col space-y-4">
      <PageHeader breadcrumbs={[{ label: 'Trash' }]} />

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-xs text-slate-500 dark:text-slate-400">
          Project
          <Select
            value={effectiveProject ?? ''}
            onChange={(e) => setProjectUuid(e.target.value || undefined)}
            className="ml-2 h-8 w-64 text-xs"
            aria-label="Filter trash by project"
          >
            {projects.length === 0 && <option value="">No projects available</option>}
            {projects.map((p) => (
              <option key={p.uuid} value={p.uuid}>
                {p.key} — {p.name}
              </option>
            ))}
          </Select>
        </label>
      </div>

      {isLoading ? (
        <PageSpinner label="Loading trash…" />
      ) : !effectiveProject ? (
        <p className="text-sm text-slate-400 dark:text-slate-500">Select a project to view deleted tasks.</p>
      ) : (trash ?? []).length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-20 text-slate-400 dark:text-slate-500">
          <Trash2 size={28} />
          <p className="text-sm">No deleted tasks in this project.</p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {(trash ?? []).map((t) => (
            <li key={t.uuid} className="flex flex-wrap items-center gap-3 py-2">
              <TaskTypeIcon type={t.type} size={13} />
              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-px font-mono text-[11px] text-slate-500 dark:bg-slate-700/60 dark:text-slate-400">
                {project ? formatTaskNumber(project.key, t.taskNumber) : `#${t.taskNumber}`}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm text-slate-900 dark:text-slate-100">{t.title}</span>
              <span className="shrink-0 text-xs text-slate-400 dark:text-slate-500">
                deleted {formatDeletedAt((t as { deletedAt?: string | null }).deletedAt)}
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => restore.mutate(t.uuid)}
                disabled={restore.isPending}
              >
                <Undo2 size={13} /> Restore
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

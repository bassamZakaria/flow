import { useState } from 'react';
import { Trash2, Undo2, X } from 'lucide-react';
import { usePermanentlyDeleteTask, useRestoreTask, useTrash } from '@/core/hooks/use-tasks';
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
  const permadelete = usePermanentlyDeleteTask();
  const project = projects.find((p) => p.uuid === effectiveProject);

  // Single-task confirmation modal for permanent delete.
  const [confirmDeleteUuid, setConfirmDeleteUuid] = useState<string | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  if (projectsLoading) return <PageSpinner label="Loading trash…" />;

  const rows = trash ?? [];

  return (
    <div className="flex h-full flex-col space-y-4">
      <PageHeader
        breadcrumbs={[{ label: 'Trash' }]}
        primaryAction={
          rows.length > 0 ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setConfirmEmpty(true)}
              disabled={permadelete.isPending}
            >
              <Trash2 size={13} /> Empty trash
            </Button>
          ) : undefined
        }
      />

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
      ) : rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-20 text-slate-400 dark:text-slate-500">
          <Trash2 size={28} />
          <p className="text-sm">No deleted tasks in this project.</p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((t) => (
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
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setConfirmDeleteUuid(t.uuid)}
                disabled={permadelete.isPending}
                aria-label={`Delete forever ${t.title}`}
                className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30"
              >
                <X size={13} /> Delete forever
              </Button>
            </li>
          ))}
        </ul>
      )}

      {confirmDeleteUuid && (
        <ConfirmDialog
          title="Delete this task forever?"
          body="This removes the task and its history from the database. This cannot be undone."
          confirmLabel="Delete forever"
          onConfirm={async () => {
            const uuid = confirmDeleteUuid;
            setConfirmDeleteUuid(null);
            await permadelete.mutateAsync(uuid);
          }}
          onCancel={() => setConfirmDeleteUuid(null)}
          pending={permadelete.isPending}
        />
      )}
      {confirmEmpty && (
        <ConfirmDialog
          title={`Empty trash for ${project?.key ?? 'this project'}?`}
          body={`All ${rows.length} task${rows.length === 1 ? '' : 's'} in trash will be permanently removed. This cannot be undone.`}
          confirmLabel="Empty trash"
          onConfirm={async () => {
            setConfirmEmpty(false);
            // Fire sequentially so one failure stops the rest and surfaces as a toast.
            for (const t of rows) {
              await permadelete.mutateAsync(t.uuid);
            }
          }}
          onCancel={() => setConfirmEmpty(false)}
          pending={permadelete.isPending}
        />
      )}
    </div>
  );
}

function ConfirmDialog({
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
  pending,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  pending: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{body}</p>
        <div className="mt-3 flex items-center justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <button
            onClick={onConfirm}
            disabled={pending}
            className="inline-flex h-7 items-center gap-1 rounded bg-red-600 px-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            <Trash2 size={12} /> {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

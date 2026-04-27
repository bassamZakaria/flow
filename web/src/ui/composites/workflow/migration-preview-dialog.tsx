import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { workflowsApi } from '@/core/api/endpoints/workflows.api';
import { Dialog } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Spinner } from '@/ui/primitives/spinner';

interface Props {
  taskUuid: string;
  targetVersionUuid: string;
  open: boolean;
  onClose: () => void;
}

export function MigrationPreviewDialog({ taskUuid, targetVersionUuid, open, onClose }: Props) {
  const qc = useQueryClient();
  const preview = useQuery({
    queryKey: ['migration-preview', taskUuid, targetVersionUuid],
    queryFn: () => workflowsApi.previewMigration(taskUuid, targetVersionUuid),
    enabled: open,
  });
  const apply = useMutation({
    mutationFn: () => workflowsApi.migrateTask(taskUuid, targetVersionUuid),
    onSuccess: () => {
      void qc.invalidateQueries({ refetchType: 'all' });
      onClose();
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => { if (!isOpen) onClose(); }}
      title="Migrate task to new workflow version"
      size="md"
      footer={
        preview.data ? (
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button
              onClick={() => apply.mutate()}
              disabled={!preview.data.currentMappable || apply.isPending}
            >
              {apply.isPending ? <Spinner size="sm" /> : 'Apply migration'}
            </Button>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-3 text-sm">
        {preview.isLoading && (
          <div className="flex justify-center py-6">
            <Spinner size="md" />
          </div>
        )}
        {preview.isError && (
          <p className="rounded bg-red-50 p-2 text-xs text-red-700 dark:bg-red-900/30 dark:text-red-300">
            Failed to load migration preview.
          </p>
        )}
        {preview.data && (
          <>
            {!preview.data.currentMappable && (
              <p className="rounded bg-red-50 p-2 text-xs text-red-700 dark:bg-red-900/30 dark:text-red-300">
                Current step is not present in the target version; auto-migration cannot proceed.
              </p>
            )}
            <MigrationSection title="Kept" items={preview.data.kept.map((k) => k.to.name)} tone="text-slate-600 dark:text-slate-400" />
            <MigrationSection title="Renamed" items={preview.data.renamed.map((r) => `${r.from.name} → ${r.to.name}`)} tone="text-amber-600 dark:text-amber-400" />
            <MigrationSection title="Removed" items={preview.data.removed.map((r) => r.name)} tone="text-red-600 dark:text-red-400" />
            <MigrationSection title="Added" items={preview.data.added.map((a) => a.name)} tone="text-green-600 dark:text-green-400" />
            {apply.isError && (
              <p className="rounded bg-red-50 p-2 text-xs text-red-700 dark:bg-red-900/30 dark:text-red-300">
                Migration failed: {(apply.error as Error).message}
              </p>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}

function MigrationSection({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className={`mb-1 text-xs font-semibold uppercase tracking-wide ${tone}`}>{title}</h3>
      <ul className="space-y-0.5 text-xs text-slate-700 dark:text-slate-300">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

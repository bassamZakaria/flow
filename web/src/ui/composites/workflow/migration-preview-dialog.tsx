import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { workflowsApi } from '@/core/api/endpoints/workflows.api';
import { Dialog } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Spinner } from '@/ui/primitives/spinner';
import { defaultMapping } from './map-removed-steps';
import { MigrationPanel } from './migration-panel';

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
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [initialised, setInitialised] = useState(false);

  const removedWithUsage = preview.data?.removedWithUsage ?? [];
  const targetSteps = preview.data?.targetSteps ?? [];

  useEffect(() => {
    // Wrappers (not the panel) own the `defaultMapping` initialisation so the
    // user's picker edits aren't silently overwritten when React Query
    // refetches in the background.
    if (preview.data && !initialised) {
      setMapping(defaultMapping(removedWithUsage, targetSteps));
      setInitialised(true);
    }
  }, [preview.data, initialised, removedWithUsage, targetSteps]);

  const apply = useMutation({
    mutationFn: () =>
      workflowsApi.migrateTask(
        taskUuid,
        targetVersionUuid,
        removedWithUsage.length > 0 ? mapping : undefined,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ refetchType: 'all' });
      onClose();
    },
  });

  const allMapped = removedWithUsage.every((r) => mapping[r.step.uuid]);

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
            <Button onClick={() => apply.mutate()} disabled={!allMapped || apply.isPending}>
              {apply.isPending ? <Spinner size="sm" /> : 'Apply migration'}
            </Button>
          </div>
        ) : undefined
      }
    >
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
          <MigrationPanel
            variant="task"
            added={preview.data.added}
            removed={preview.data.removed}
            renamed={preview.data.renamed}
            kept={preview.data.kept}
            removedWithUsage={removedWithUsage}
            targetSteps={targetSteps}
            mapping={mapping}
            onMappingChange={setMapping}
          />
          {apply.isError && (
            <p className="mt-3 rounded bg-red-50 p-2 text-xs text-red-700 dark:bg-red-900/30 dark:text-red-300">
              Migration failed: {(apply.error as Error).message}
            </p>
          )}
        </>
      )}
    </Dialog>
  );
}

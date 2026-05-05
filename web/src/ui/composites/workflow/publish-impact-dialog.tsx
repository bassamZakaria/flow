import { useEffect, useMemo, useState } from 'react';
import { Dialog } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Spinner } from '@/ui/primitives/spinner';
import {
  useWorkflowMigrationImpact,
  useMigrateWorkflowTasks,
} from '@/core/hooks/use-project-workflow';
import { defaultMapping } from './map-removed-steps';
import { MigrationPanel } from './migration-panel';
import type { WorkflowMigrationFailure } from '@/core/types/workflow';
import { useToast } from '@/ui/composites/shared/toast';

interface Props {
  workflowUuid: string;
  workflowName: string;
  targetVersionUuid: string;
  targetVersionNumber: number;
  open: boolean;
  onClose: () => void;
}

export function PublishImpactDialog({
  workflowUuid,
  workflowName,
  targetVersionUuid,
  targetVersionNumber,
  open,
  onClose,
}: Props) {
  const impact = useWorkflowMigrationImpact(workflowUuid, targetVersionUuid, open);
  const apply = useMigrateWorkflowTasks();
  const toast = useToast();

  const removedWithUsage = impact.data?.removedWithUsage ?? [];
  const targetSteps = impact.data?.targetSteps ?? [];

  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [initialised, setInitialised] = useState(false);
  const [failures, setFailures] = useState<WorkflowMigrationFailure[]>([]);

  useEffect(() => {
    if (!open) {
      setInitialised(false);
      setMapping({});
      setFailures([]);
    }
  }, [open]);

  useEffect(() => {
    // Wrappers (not the panel) own the `defaultMapping` initialisation so the
    // user's picker edits aren't silently overwritten when React Query
    // refetches in the background.
    if (impact.data && !initialised) {
      setMapping(defaultMapping(removedWithUsage, targetSteps));
      setInitialised(true);
    }
  }, [impact.data, initialised, removedWithUsage, targetSteps]);

  const allMapped = useMemo(
    () => removedWithUsage.every((r) => mapping[r.step.uuid]),
    [removedWithUsage, mapping],
  );

  async function applyMigration(onlyProjectUuids?: string[]) {
    try {
      const result = await apply.mutateAsync({
        workflowUuid,
        targetVersionUuid,
        stepMapping: removedWithUsage.length > 0 ? mapping : undefined,
        onlyProjectUuids,
      });
      const succeededMessage = `Migrated ${result.migratedTasks} task${result.migratedTasks === 1 ? '' : 's'} across ${result.migratedProjects} project${result.migratedProjects === 1 ? '' : 's'}.`;
      if (result.failures.length > 0) {
        setFailures(result.failures);
        toast.error(
          `${succeededMessage} ${result.failures.length} project${result.failures.length === 1 ? '' : 's'} failed.`,
        );
      } else {
        setFailures([]);
        toast.success(succeededMessage);
        onClose();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Migration failed';
      toast.error(message);
    }
  }

  const data = impact.data;
  const totalTasks = data?.totalTasks ?? 0;

  const ctaLabel = (() => {
    if (apply.isPending) return 'Migrating…';
    if (totalTasks === 0) return 'Done';
    return `Migrate ${totalTasks} task${totalTasks === 1 ? '' : 's'}`;
  })();

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={`Published v${targetVersionNumber} of ${workflowName}`}
      size="lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={apply.isPending}>
            {totalTasks === 0 ? 'Close' : 'Skip for now'}
          </Button>
          {totalTasks > 0 && (
            <Button
              onClick={() => applyMigration()}
              disabled={apply.isPending || !allMapped}
              title={!allMapped ? 'Map every removed step before migrating' : undefined}
            >
              {apply.isPending ? <Spinner size="sm" /> : ctaLabel}
            </Button>
          )}
        </div>
      }
    >
      {impact.isLoading && (
        <div className="flex justify-center py-6">
          <Spinner size="md" />
        </div>
      )}
      {impact.isError && (
        <p className="rounded bg-red-50 p-2 text-xs text-red-700 dark:bg-red-900/30 dark:text-red-300">
          Failed to load migration impact. You can still migrate later from the
          board or list view of each project.
        </p>
      )}
      {data && totalTasks === 0 && failures.length === 0 && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-800/40 dark:bg-emerald-900/20 dark:text-emerald-300">
          No in-flight tasks need migration — every assigned project is already
          on the new version.
        </div>
      )}
      {data && (totalTasks > 0 || failures.length > 0) && (
        <MigrationPanel
          variant="workflow"
          targetVersionLabel={`v${targetVersionNumber}`}
          added={[]}
          removed={removedWithUsage.map((u) => u.step)}
          renamed={[]}
          kept={[]}
          removedWithUsage={removedWithUsage}
          targetSteps={targetSteps}
          mapping={mapping}
          onMappingChange={setMapping}
          totalTasks={totalTasks}
          autoMigratable={data.autoMigratableCount}
          needsMapping={data.needsMappingCount}
          projects={data.projects.map((p) => ({
            projectUuid: p.projectUuid,
            projectName: p.projectName,
            taskCount: p.taskUuids.length,
            needsMappingCount: p.needsMappingCount,
          }))}
          failures={failures}
          onRetryFailed={() => applyMigration(failures.map((f) => f.projectUuid))}
          retryFailedDisabled={apply.isPending}
        />
      )}
    </Dialog>
  );
}

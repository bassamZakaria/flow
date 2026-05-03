import { useEffect, useMemo, useState } from 'react';
import { Dialog } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Spinner } from '@/ui/primitives/spinner';
import {
  useWorkflowMigrationImpact,
  useMigrateWorkflowTasks,
} from '@/core/hooks/use-project-workflow';
import { MapRemovedSteps, defaultMapping } from './map-removed-steps';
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

  useEffect(() => {
    if (!open) {
      setInitialised(false);
      setMapping({});
    }
  }, [open]);

  useEffect(() => {
    if (impact.data && !initialised) {
      setMapping(defaultMapping(removedWithUsage, targetSteps));
      setInitialised(true);
    }
  }, [impact.data, initialised, removedWithUsage, targetSteps]);

  const allMapped = useMemo(
    () => removedWithUsage.every((r) => mapping[r.step.uuid]),
    [removedWithUsage, mapping],
  );

  async function applyMigration() {
    try {
      const result = await apply.mutateAsync({
        workflowUuid,
        targetVersionUuid,
        stepMapping: removedWithUsage.length > 0 ? mapping : undefined,
      });
      toast.success(
        `Migrated ${result.migratedTasks} task${result.migratedTasks === 1 ? '' : 's'} across ${result.migratedProjects} project${result.migratedProjects === 1 ? '' : 's'}.`,
      );
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Migration failed';
      toast.error(message);
    }
  }

  const data = impact.data;
  const totalTasks = data?.totalTasks ?? 0;
  const auto = data?.autoMigratableCount ?? 0;
  const needsMapping = data?.needsMappingCount ?? 0;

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
              onClick={applyMigration}
              disabled={apply.isPending || !allMapped}
              title={!allMapped ? 'Map every removed step before migrating' : undefined}
            >
              {apply.isPending ? <Spinner size="sm" /> : ctaLabel}
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4 text-sm">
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
        {data && (
          <>
            {totalTasks === 0 ? (
              <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-800/40 dark:bg-emerald-900/20 dark:text-emerald-300">
                No in-flight tasks need migration — every assigned project is
                already on the new version.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <Stat label="In-flight tasks" value={totalTasks} tone="text-slate-700 dark:text-slate-200" />
                <Stat label="Auto-migratable" value={auto} tone="text-emerald-700 dark:text-emerald-300" />
                <Stat label="Need mapping" value={needsMapping} tone={needsMapping > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-500 dark:text-slate-400'} />
              </div>
            )}

            {totalTasks > 0 && (
              <MapRemovedSteps
                removedWithUsage={removedWithUsage}
                targetSteps={targetSteps}
                value={mapping}
                onChange={setMapping}
              />
            )}

            {data.projects.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Affected projects
                </h3>
                <ul className="space-y-1">
                  {data.projects.map((p) => (
                    <li
                      key={p.projectUuid}
                      className="flex items-center justify-between gap-2 rounded border border-slate-200 px-2 py-1.5 text-xs dark:border-slate-700"
                    >
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">{p.projectName}</span>
                      <span className="shrink-0 text-slate-500 dark:text-slate-400">
                        {p.taskUuids.length} task{p.taskUuids.length === 1 ? '' : 's'}
                        {p.needsMappingCount > 0 && (
                          <span className="ml-2 text-amber-700 dark:text-amber-300">
                            · {p.needsMappingCount} need mapping
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-md border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
      <div className={`text-lg font-semibold ${tone}`}>{value}</div>
      <div className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</div>
    </div>
  );
}

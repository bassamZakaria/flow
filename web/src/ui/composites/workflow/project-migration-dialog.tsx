import { useEffect, useMemo, useState } from 'react';
import { Dialog } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Spinner } from '@/ui/primitives/spinner';
import { useProjectMigrationPreview, useMigrateProjectTasks } from '@/core/hooks/use-project-workflow';
import { MapRemovedSteps, defaultMapping } from './map-removed-steps';

interface Props {
  projectUuid: string;
  targetVersionUuid: string;
  targetVersionNumber: number;
  onClose: () => void;
}

export function ProjectMigrationDialog({ projectUuid, targetVersionUuid, targetVersionNumber, onClose }: Props) {
  const preview = useProjectMigrationPreview(projectUuid, targetVersionUuid);
  const apply = useMigrateProjectTasks();
  const tasks = preview.data ?? [];
  const removedWithUsage = tasks[0]?.preview.removedWithUsage ?? [];
  const targetSteps = tasks[0]?.preview.targetSteps ?? [];

  const eligibleUuids = useMemo(() => tasks.map((t) => t.taskUuid), [tasks]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [initialised, setInitialised] = useState(false);

  useEffect(() => {
    if (preview.data && !initialised) {
      setSelected(new Set(eligibleUuids));
      setMapping(defaultMapping(removedWithUsage, targetSteps));
      setInitialised(true);
    }
  }, [preview.data, initialised, eligibleUuids, removedWithUsage, targetSteps]);

  function toggle(uuid: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(uuid) ? next.delete(uuid) : next.add(uuid);
      return next;
    });
  }

  const allMapped = removedWithUsage.every((r) => mapping[r.step.uuid]);

  async function applyMigration() {
    await apply.mutateAsync({
      projectUuid,
      targetVersionUuid,
      taskUuids: Array.from(selected),
      stepMapping: removedWithUsage.length > 0 ? mapping : undefined,
    });
    onClose();
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={`Migrate project tasks to v${targetVersionNumber}`}
      size="lg"
      footer={
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            onClick={applyMigration}
            disabled={apply.isPending || selected.size === 0 || !allMapped}
          >
            {apply.isPending ? <Spinner size="sm" /> : `Migrate ${selected.size} task(s)`}
          </Button>
        </div>
      }
    >
      <div className="max-h-[60vh] space-y-4 overflow-auto text-sm">
        {preview.isLoading && (
          <div className="flex justify-center py-6">
            <Spinner size="md" />
          </div>
        )}
        {preview.data && (
          <MapRemovedSteps
            removedWithUsage={removedWithUsage}
            targetSteps={targetSteps}
            value={mapping}
            onChange={setMapping}
          />
        )}
        <div className="space-y-2">
          {tasks.length === 0 && !preview.isLoading && (
            <p className="text-xs text-slate-500">No in-flight tasks need migration.</p>
          )}
          {tasks.map((t) => {
            const p = t.preview;
            const summary = `${p.kept.length} kept · ${p.renamed.length} renamed · ${p.added.length} added · ${p.removed.length} removed`;
            return (
              <label
                key={t.taskUuid}
                className="flex items-start gap-2 rounded border border-slate-200 p-2 dark:border-slate-700 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selected.has(t.taskUuid)}
                  onChange={() => toggle(t.taskUuid)}
                  className="mt-0.5 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{t.taskTitle}</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">{summary}</p>
                </div>
              </label>
            );
          })}
          {apply.isError && (
            <p className="rounded bg-red-50 p-2 text-xs text-red-700 dark:bg-red-900/30 dark:text-red-300">
              Migration failed: {(apply.error as Error).message}
            </p>
          )}
        </div>
      </div>
    </Dialog>
  );
}

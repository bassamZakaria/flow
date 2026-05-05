import { useEffect, useMemo, useState } from 'react';
import { Dialog } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Spinner } from '@/ui/primitives/spinner';
import { useProjectMigrationPreview, useMigrateProjectTasks } from '@/core/hooks/use-project-workflow';
import { defaultMapping } from './map-removed-steps';
import { MigrationPanel, type MigrationPanelTaskRow } from './migration-panel';

interface Props {
  projectUuid: string;
  targetVersionUuid: string;
  targetVersionNumber: number;
  sourceVersionNumber?: number;
  onClose: () => void;
}

export function ProjectMigrationDialog({
  projectUuid,
  targetVersionUuid,
  targetVersionNumber,
  sourceVersionNumber,
  onClose,
}: Props) {
  const preview = useProjectMigrationPreview(projectUuid, targetVersionUuid);
  const apply = useMigrateProjectTasks();
  const data = preview.data;
  const tasks = useMemo(() => data?.tasks ?? [], [data]);
  // Project-wide aggregate is the source of truth for the picker. The bug we
  // are fixing: previously the FE read removedWithUsage from tasks[0].preview,
  // which is filtered per-task and silently missed rows used by other tasks.
  const removedWithUsage = data?.aggregateRemovedWithUsage ?? [];
  // Diff (kept/renamed/added/removed) is identical across every task in the
  // project — they all see the same workflow version change. Pull from any
  // task. If there are no tasks, no diff to render.
  const sampleDiff = tasks[0]?.preview;
  const targetSteps = sampleDiff?.targetSteps ?? [];

  const eligibleUuids = useMemo(() => tasks.map((t) => t.taskUuid), [tasks]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [initialised, setInitialised] = useState(false);

  useEffect(() => {
    // Wrappers (not the panel) own the `defaultMapping` initialisation so the
    // user's picker edits aren't silently overwritten when React Query
    // refetches in the background.
    if (preview.data && !initialised) {
      setSelected(new Set(eligibleUuids));
      setMapping(defaultMapping(removedWithUsage, targetSteps));
      setInitialised(true);
    }
  }, [preview.data, initialised, eligibleUuids, removedWithUsage, targetSteps]);

  function toggle(uuid: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(uuid)) next.delete(uuid);
      else next.add(uuid);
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

  const taskRows: MigrationPanelTaskRow[] = tasks.map((t) => ({
    taskUuid: t.taskUuid,
    taskTitle: t.taskTitle,
    selected: selected.has(t.taskUuid),
    onToggleSelected: () => toggle(t.taskUuid),
    keptCount: t.preview.kept.length,
    renamedCount: t.preview.renamed.length,
    addedCount: t.preview.added.length,
    removedCount: t.preview.removed.length,
  }));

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
      <div className="max-h-[60vh] overflow-auto">
        {preview.isLoading && (
          <div className="flex justify-center py-6">
            <Spinner size="md" />
          </div>
        )}
        {preview.data && tasks.length === 0 && (
          <p className="text-xs text-slate-500">No in-flight tasks need migration.</p>
        )}
        {preview.data && tasks.length > 0 && sampleDiff && (
          <MigrationPanel
            variant="project"
            sourceVersionLabel={sourceVersionNumber !== undefined ? `v${sourceVersionNumber}` : 'Current'}
            targetVersionLabel={`v${targetVersionNumber}`}
            added={sampleDiff.added}
            removed={sampleDiff.removed}
            renamed={sampleDiff.renamed}
            kept={sampleDiff.kept}
            removedWithUsage={removedWithUsage}
            targetSteps={targetSteps}
            mapping={mapping}
            onMappingChange={setMapping}
            totalTasks={tasks.length}
            autoMigratable={tasks.filter((t) => t.preview.currentMappable).length}
            needsMapping={tasks.filter((t) => !t.preview.currentMappable).length}
            tasks={taskRows}
          />
        )}
        {apply.isError && (
          <p className="mt-2 rounded bg-red-50 p-2 text-xs text-red-700 dark:bg-red-900/30 dark:text-red-300">
            Migration failed: {(apply.error as Error).message}
          </p>
        )}
      </div>
    </Dialog>
  );
}

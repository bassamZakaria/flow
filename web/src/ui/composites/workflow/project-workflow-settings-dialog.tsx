import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Dialog } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Select } from '@/ui/primitives/input';
import { Spinner } from '@/ui/primitives/spinner';
import { useWorkflows } from '@/core/hooks/use-workflows';
import { useProjectWorkflowAssignment, useAssignProjectWorkflow } from '@/core/hooks/use-project-workflow';
import { workflowsApi } from '@/core/api/endpoints/workflows.api';
import { WorkflowVersionStatus, WorkflowStatus } from '@/core/types/workflow';
import { useToast } from '@/ui/composites/shared/toast';

interface Props {
  open: boolean;
  onClose: () => void;
  projectUuid: string;
}

export function ProjectWorkflowSettingsDialog({ open, onClose, projectUuid }: Props) {
  const toast = useToast();
  const { data: workflows, isLoading: workflowsLoading } =
    useWorkflows({ status: WorkflowStatus.Active });
  const { data: assignment } = useProjectWorkflowAssignment(projectUuid, open);
  const assign = useAssignProjectWorkflow();

  const [selectedWorkflowUuid, setSelectedWorkflowUuid] = useState<string>('');
  const [selectedVersionUuid, setSelectedVersionUuid] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    setSelectedWorkflowUuid(assignment?.workflow?.uuid ?? '');
    setSelectedVersionUuid(assignment?.workflowVersion?.uuid ?? '');
  }, [open, assignment?.workflow?.uuid, assignment?.workflowVersion?.uuid]);

  const versionsQuery = useQuery({
    queryKey: ['workflow-versions', selectedWorkflowUuid],
    queryFn: () => workflowsApi.listVersions(selectedWorkflowUuid),
    enabled: open && !!selectedWorkflowUuid,
  });
  const publishedVersions = (versionsQuery.data ?? []).filter(
    (v) => v.status === WorkflowVersionStatus.Published,
  );

  useEffect(() => {
    if (!selectedWorkflowUuid || publishedVersions.length === 0) return;
    if (!publishedVersions.some((v) => v.uuid === selectedVersionUuid)) {
      const wf = workflows?.find((w) => w.uuid === selectedWorkflowUuid);
      const fallback = wf?.currentVersion?.uuid ?? publishedVersions[0]?.uuid ?? '';
      setSelectedVersionUuid(fallback);
    }
  }, [selectedWorkflowUuid, publishedVersions, selectedVersionUuid, workflows]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedWorkflowUuid || !selectedVersionUuid) return;
    try {
      await assign.mutateAsync({
        projectUuid,
        workflowUuid: selectedWorkflowUuid,
        workflowVersionUuid: selectedVersionUuid,
      });
      toast.success('Workflow updated for this project');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to assign workflow');
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }} title="Project workflow">
      <form onSubmit={submit} className="space-y-4">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Pick the workflow and the published version this project's tasks should use. New tasks
          will be created on the selected version.
        </p>

        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Workflow</span>
          <Select
            value={selectedWorkflowUuid}
            onChange={(e) => setSelectedWorkflowUuid(e.target.value)}
            aria-label="Workflow"
            disabled={workflowsLoading}
            required
          >
            <option value="" disabled>Select a workflow…</option>
            {(workflows ?? []).map((w) => (
              <option key={w.uuid} value={w.uuid}>{w.name}</option>
            ))}
          </Select>
        </label>

        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Version</span>
          <Select
            value={selectedVersionUuid}
            onChange={(e) => setSelectedVersionUuid(e.target.value)}
            aria-label="Workflow version"
            disabled={!selectedWorkflowUuid || versionsQuery.isLoading || publishedVersions.length === 0}
            required
          >
            <option value="" disabled>Select a version…</option>
            {publishedVersions.map((v) => {
              const wf = workflows?.find((w) => w.uuid === selectedWorkflowUuid);
              const isCurrent = wf?.currentVersion?.uuid === v.uuid;
              return (
                <option key={v.uuid} value={v.uuid}>
                  v{v.versionNumber}{isCurrent ? ' (current)' : ''}
                </option>
              );
            })}
          </Select>
          {selectedWorkflowUuid && !versionsQuery.isLoading && publishedVersions.length === 0 && (
            <span className="mt-1 block text-xs text-amber-600 dark:text-amber-400">
              This workflow has no published versions.
            </span>
          )}
        </label>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" type="button" onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            disabled={
              assign.isPending
              || !selectedWorkflowUuid
              || !selectedVersionUuid
            }
          >
            {assign.isPending ? <Spinner size="sm" /> : 'Save'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

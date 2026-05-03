import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  useWorkflow,
  usePublishWorkflowVersion,
  useCreateWorkflowVersion,
  usePatchWorkflow,
  useDeleteWorkflow,
  useSetEnforceConnections,
  useSetAutoMigrateOnPublish,
} from '@/core/hooks/use-workflows';
import { useWorkflowEditor } from '@/core/hooks/use-workflow-editor';
import { workflowsApi } from '@/core/api/endpoints/workflows.api';
import { WorkflowVersionStatus, type WorkflowStatus } from '@/core/types/workflow';
import { Skeleton } from '@/ui/primitives/skeleton';
import { WorkflowEditorHeader } from '@/ui/composites/workflow/workflow-editor-header';
import { WorkflowEditorPanel } from '@/ui/composites/workflow/workflow-editor-panel';
import { WorkflowFlowChart } from '@/ui/composites/workflow/workflow-flow-chart';
import { PublishImpactDialog } from '@/ui/composites/workflow/publish-impact-dialog';
import { useConfirm } from '@/ui/composites/shared/confirm-dialog';
import { useToast } from '@/ui/composites/shared/toast';

export function WorkflowEditorPage() {
  const navigate = useNavigate();
  const { workflowUuid, versionUuid: pinnedVersionUuid } = useParams();
  const { data: workflow } = useWorkflow(workflowUuid);
  const patchWorkflow = usePatchWorkflow();
  const deleteWorkflow = useDeleteWorkflow();
  const setEnforceConnections = useSetEnforceConnections();
  const setAutoMigrateOnPublish = useSetAutoMigrateOnPublish();

  const versionsQuery = useQuery({
    queryKey: ['workflow-versions', workflowUuid],
    queryFn: () => workflowsApi.listVersions(workflowUuid!),
    enabled: !!workflowUuid,
  });
  const versions = versionsQuery.data;
  const latestDraft = versions?.find(v => v.status === WorkflowVersionStatus.Draft);

  const versionUuid =
    pinnedVersionUuid
    ?? latestDraft?.uuid
    ?? workflow?.currentVersion?.uuid
    ?? versions?.[0]?.uuid;

  const editor = useWorkflowEditor(versionUuid);
  const publish = usePublishWorkflowVersion();
  const createDraft = useCreateWorkflowVersion(workflowUuid);
  const confirm = useConfirm();
  const toast = useToast();

  const [selectedStepUuid, setSelectedStepUuid] = useState<string | null>(null);
  const [publishedVersion, setPublishedVersion] = useState<{ uuid: string; versionNumber: number } | null>(null);

  if (!workflow || !editor.tree) return <Skeleton className="m-6 h-96" />;
  const tree = editor.tree;
  const isReadOnly = tree.version.status === WorkflowVersionStatus.Published;

  function handlePublish() {
    publish.mutate(tree.version.uuid, {
      onSuccess: (newVersion) => {
        setPublishedVersion({ uuid: newVersion.uuid, versionNumber: newVersion.versionNumber });
      },
      onError: (err) => {
        const message = err instanceof Error ? err.message : 'Failed to publish workflow';
        toast.error(message);
      },
    });
  }

  function handleCreateDraft() {
    createDraft.mutate(undefined, {
      onSuccess: (newVersion) => {
        // When the URL pins a specific version (e.g. user came from the
        // version switcher on the published v1), the resolver above prefers
        // pinnedVersionUuid over the new draft, so the editor would NOT
        // switch in place. Navigate to the new draft so the URL pin
        // matches the editable version.
        if (pinnedVersionUuid && pinnedVersionUuid !== newVersion.uuid) {
          navigate(`/workflows/${workflowUuid}/v/${newVersion.uuid}`);
        }
      },
    });
  }

  function handleToggleStatus(next: WorkflowStatus) {
    if (!workflow) return;
    patchWorkflow.mutate({ uuid: workflow.uuid, patch: { status: next } });
  }

  async function handleDelete() {
    if (!workflow) return;
    const ok = await confirm({
      title: `Delete workflow "${workflow.name}"?`,
      message: 'This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    deleteWorkflow.mutate(workflow.uuid, {
      onSuccess: () => navigate('/workflows'),
      onError: (err) => {
        const message = err instanceof Error ? err.message : 'Failed to delete workflow';
        toast.error(message);
      },
    });
  }

  return (
    <div className="flex h-full flex-col">
      <WorkflowEditorHeader
        workflow={workflow}
        version={tree.version}
        versions={versions}
        onSelectVersion={(uuid) => navigate(`/workflows/${workflowUuid}/v/${uuid}`)}
        isSaving={editor.isSaving}
        dirty={editor.dirty}
        lastSavedAt={editor.lastSavedAt}
        saveError={editor.saveError}
        onSaveNow={editor.saveNow}
        onPublish={handlePublish}
        onCreateDraft={handleCreateDraft}
        isCreatingDraft={createDraft.isPending}
        onToggleStatus={handleToggleStatus}
        onDelete={handleDelete}
      />
      {isReadOnly && (
        <div className="flex items-center gap-3 border-b border-amber-200 bg-amber-50 px-6 py-2 dark:border-amber-800/40 dark:bg-amber-900/20">
          <span className="text-xs text-amber-700 dark:text-amber-300">
            This is the published v{tree.version.versionNumber}. Click &ldquo;Edit&rdquo; to switch to an editable draft.
          </span>
        </div>
      )}
      {!isReadOnly && editor.validation && editor.validation.errors.length > 0 && (
        <div className="flex items-center gap-3 border-b border-red-200 bg-red-50 px-6 py-2 dark:border-red-900/40 dark:bg-red-900/20">
          <span className="text-xs text-red-700 dark:text-red-300">
            {editor.validation.errors.length} validation error(s) — fix before publishing.
          </span>
        </div>
      )}

      <div className="flex flex-1 overflow-hidden">
        <WorkflowEditorPanel
          workflow={workflow}
          tree={tree}
          validation={editor.validation}
          readOnly={isReadOnly}
          onChange={isReadOnly ? () => {} : editor.update}
          onEnforceConnections={(enabled) => setEnforceConnections.mutate({ workflowUuid: workflow.uuid, enabled })}
          onAutoMigrateOnPublish={(enabled) => setAutoMigrateOnPublish.mutate({ workflowUuid: workflow.uuid, enabled })}
          selectedStepUuid={selectedStepUuid}
          onSelectStep={setSelectedStepUuid}
        />
        <div className="flex-1">
          <WorkflowFlowChart
            tree={tree}
            validation={editor.validation}
            selectedStepUuid={selectedStepUuid}
            onSelectStep={setSelectedStepUuid}
          />
        </div>
      </div>

      {publishedVersion && (
        <PublishImpactDialog
          open
          workflowUuid={workflow.uuid}
          workflowName={workflow.name}
          targetVersionUuid={publishedVersion.uuid}
          targetVersionNumber={publishedVersion.versionNumber}
          onClose={() => setPublishedVersion(null)}
        />
      )}
    </div>
  );
}

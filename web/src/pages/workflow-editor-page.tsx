import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useWorkflow, usePublishWorkflowVersion, useCreateWorkflowVersion } from '@/core/hooks/use-workflows';
import { useWorkflowEditor } from '@/core/hooks/use-workflow-editor';
import { workflowsApi } from '@/core/api/endpoints/workflows.api';
import { WorkflowVersionStatus } from '@/core/types/workflow';
import { Skeleton } from '@/ui/primitives/skeleton';
import { WorkflowEditorHeader } from '@/ui/composites/workflow/workflow-editor-header';
import { WorkflowFlowChart } from '@/ui/composites/workflow/workflow-flow-chart';
import { WorkflowStepInspector } from '@/ui/composites/workflow/workflow-step-inspector';

export function WorkflowEditorPage() {
  const { workflowUuid, versionUuid: pinnedVersionUuid } = useParams();
  const navigate = useNavigate();
  const { data: workflow } = useWorkflow(workflowUuid);
  const fallbackVersions = useQuery({
    queryKey: ['workflow-versions', workflowUuid],
    queryFn: () => workflowsApi.listVersions(workflowUuid!),
    enabled: !!workflowUuid && !pinnedVersionUuid && !workflow?.currentVersion?.uuid,
  });
  const versionUuid = pinnedVersionUuid ?? workflow?.currentVersion?.uuid ?? fallbackVersions.data?.[0]?.uuid;
  const editor = useWorkflowEditor(versionUuid);
  const publish = usePublishWorkflowVersion();
  const createDraft = useCreateWorkflowVersion(workflowUuid);

  const [selectedStepUuid, setSelectedStepUuid] = useState<string | null>(null);

  if (!workflow || !editor.tree) return <Skeleton className="m-6 h-96" />;
  const tree = editor.tree;
  const isReadOnly = tree.version.status === WorkflowVersionStatus.Published;

  function handleCreateDraft() {
    createDraft.mutate(undefined, {
      onSuccess: (newVersion) => {
        navigate(`/workflows/${workflowUuid}/v/${newVersion.uuid}`);
      },
    });
  }

  return (
    <div className="flex h-full flex-col">
      <WorkflowEditorHeader
        workflow={workflow}
        version={tree.version}
        isSaving={editor.isSaving}
        dirty={editor.dirty}
        lastSavedAt={editor.lastSavedAt}
        saveError={editor.saveError}
        onSaveNow={editor.saveNow}
        onPublish={() => publish.mutate(tree.version.uuid)}
        onCreateDraft={handleCreateDraft}
        isCreatingDraft={createDraft.isPending}
      />
      {isReadOnly && (
        <div className="flex items-center gap-3 border-b border-amber-200 bg-amber-50 px-6 py-2 dark:border-amber-800/40 dark:bg-amber-900/20">
          <span className="text-xs text-amber-700 dark:text-amber-300">
            This version is published and read-only. Click &ldquo;Edit&rdquo; to create v{tree.version.versionNumber + 1} draft.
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
        <div className="flex-1">
          <WorkflowFlowChart
            tree={tree}
            onChange={editor.update}
            onSelectStep={setSelectedStepUuid}
            validation={editor.validation}
            readOnly={isReadOnly}
          />
        </div>
        {selectedStepUuid && (
          <WorkflowStepInspector
            tree={tree}
            stepUuid={selectedStepUuid}
            validation={editor.validation}
            readOnly={isReadOnly}
            onChange={isReadOnly ? () => {} : editor.update}
            onClose={() => setSelectedStepUuid(null)}
          />
        )}
      </div>
    </div>
  );
}

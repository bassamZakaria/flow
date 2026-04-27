import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useWorkflow, usePublishWorkflowVersion, useCreateWorkflowVersion } from '@/core/hooks/use-workflows';
import { useWorkflowEditor } from '@/core/hooks/use-workflow-editor';
import { workflowsApi } from '@/core/api/endpoints/workflows.api';
import { WorkflowVersionStatus } from '@/core/types/workflow';
import { Skeleton } from '@/ui/primitives/skeleton';
import { WorkflowEditorHeader } from '@/ui/composites/workflow/workflow-editor-header';
import { WorkflowViewSwitcher, type WorkflowEditorView } from '@/ui/composites/workflow/workflow-view-switcher';
import { WorkflowViewList } from '@/ui/composites/workflow/workflow-view-list';
import { WorkflowViewPhases } from '@/ui/composites/workflow/workflow-view-phases';
import { WorkflowViewTimeline } from '@/ui/composites/workflow/workflow-view-timeline';
import { WorkflowViewGraph } from '@/ui/composites/workflow/workflow-view-graph';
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

  const [view, setView] = useState<WorkflowEditorView>('phases');
  const [selectedStepUuid, setSelectedStepUuid] = useState<string | null>(null);

  if (!workflow || !editor.tree) return <Skeleton className="m-6 h-96" />;
  const tree = editor.tree;
  const isReadOnly = tree.version.status === WorkflowVersionStatus.Published;

  const noop = () => {};
  const handleUpdate = isReadOnly ? noop : editor.update;
  const handleSelectStep = isReadOnly ? noop : setSelectedStepUuid;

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
      <div className="flex items-center gap-3 border-b border-slate-200 px-6 py-2 dark:border-slate-700">
        <WorkflowViewSwitcher value={view} onChange={setView} />
        {!isReadOnly && editor.validation && editor.validation.errors.length > 0 && (
          <span className="text-xs text-red-600 dark:text-red-400">
            {editor.validation.errors.length} validation error(s)
          </span>
        )}
      </div>
      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-auto">
          {view === 'phases'   && <WorkflowViewPhases   tree={tree} onChange={handleUpdate} onSelectStep={handleSelectStep} readOnly={isReadOnly} />}
          {view === 'timeline' && <WorkflowViewTimeline tree={tree} onChange={handleUpdate} onSelectStep={handleSelectStep} />}
          {view === 'list'     && <WorkflowViewList     tree={tree} onChange={handleUpdate} onSelectStep={handleSelectStep} readOnly={isReadOnly} />}
          {view === 'graph'    && <WorkflowViewGraph    tree={tree} onChange={handleUpdate} onSelectStep={handleSelectStep} />}
        </div>
        {selectedStepUuid && !isReadOnly && (
          <WorkflowStepInspector
            tree={tree}
            stepUuid={selectedStepUuid}
            onChange={editor.update}
            onClose={() => setSelectedStepUuid(null)}
          />
        )}
      </div>
    </div>
  );
}

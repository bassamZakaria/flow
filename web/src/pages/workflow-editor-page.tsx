import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useWorkflow, usePublishWorkflowVersion } from '@/core/hooks/use-workflows';
import { useWorkflowEditor } from '@/core/hooks/use-workflow-editor';
import { workflowsApi } from '@/core/api/endpoints/workflows.api';
import { Skeleton } from '@/ui/primitives/skeleton';
import { WorkflowEditorHeader } from '@/ui/composites/workflow/workflow-editor-header';
import { WorkflowViewSwitcher, type WorkflowEditorView } from '@/ui/composites/workflow/workflow-view-switcher';
import { WorkflowViewList } from '@/ui/composites/workflow/workflow-view-list';
import { WorkflowViewPhases } from '@/ui/composites/workflow/workflow-view-phases';
import { WorkflowViewTimeline } from '@/ui/composites/workflow/workflow-view-timeline';
import { WorkflowViewGraph } from '@/ui/composites/workflow/workflow-view-graph';
import { WorkflowStepInspector } from '@/ui/composites/workflow/workflow-step-inspector';

export function WorkflowEditorPage() {
  const { workflowUuid } = useParams();
  const { data: workflow } = useWorkflow(workflowUuid);
  const fallbackVersions = useQuery({
    queryKey: ['workflow-versions', workflowUuid],
    queryFn: () => workflowsApi.listVersions(workflowUuid!),
    enabled: !!workflowUuid && !workflow?.currentVersion?.uuid,
  });
  const versionUuid = workflow?.currentVersion?.uuid ?? fallbackVersions.data?.[0]?.uuid;
  const editor = useWorkflowEditor(versionUuid);
  const publish = usePublishWorkflowVersion();

  const [view, setView] = useState<WorkflowEditorView>('phases');
  const [selectedStepUuid, setSelectedStepUuid] = useState<string | null>(null);

  if (!workflow || !editor.tree) return <Skeleton className="m-6 h-96" />;
  const tree = editor.tree;

  return (
    <div className="flex h-full flex-col">
      <WorkflowEditorHeader
        workflow={workflow}
        version={tree.version}
        isSaving={editor.isSaving}
        onPublish={() => publish.mutate(tree.version.uuid)}
      />
      <div className="flex items-center gap-3 border-b border-slate-200 px-6 py-2 dark:border-slate-700">
        <WorkflowViewSwitcher value={view} onChange={setView} />
        {editor.validation && editor.validation.errors.length > 0 && (
          <span className="text-xs text-red-600 dark:text-red-400">
            {editor.validation.errors.length} validation error(s)
          </span>
        )}
      </div>
      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-auto">
          {view === 'phases'   && <WorkflowViewPhases   tree={tree} onChange={editor.update} onSelectStep={setSelectedStepUuid} />}
          {view === 'timeline' && <WorkflowViewTimeline tree={tree} onChange={editor.update} onSelectStep={setSelectedStepUuid} />}
          {view === 'list'     && <WorkflowViewList     tree={tree} onChange={editor.update} onSelectStep={setSelectedStepUuid} />}
          {view === 'graph'    && <WorkflowViewGraph    tree={tree} onChange={editor.update} onSelectStep={setSelectedStepUuid} />}
        </div>
        {selectedStepUuid && (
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

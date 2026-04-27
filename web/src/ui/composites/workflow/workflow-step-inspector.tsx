import type { WorkflowVersionTree } from '@/core/types/workflow';

interface Props {
  tree: WorkflowVersionTree;
  stepUuid: string;
  onChange: (next: WorkflowVersionTree) => void;
  onClose: () => void;
}

export function WorkflowStepInspector({ tree, stepUuid, onClose }: Props) {
  const step = tree.steps.find(s => s.uuid === stepUuid);
  return (
    <aside className="w-96 shrink-0 border-l border-slate-200 p-4 dark:border-slate-700">
      <button type="button" onClick={onClose} className="text-xs underline">Close</button>
      <p className="mt-2 text-sm">Inspector stub for: {step?.name ?? '(unknown)'}</p>
    </aside>
  );
}

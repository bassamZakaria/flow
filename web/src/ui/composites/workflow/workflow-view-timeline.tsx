import type { WorkflowVersionTree } from '@/core/types/workflow';

interface Props {
  tree: WorkflowVersionTree;
  onChange: (next: WorkflowVersionTree) => void;
  onSelectStep: (uuid: string) => void;
}

export function WorkflowViewTimeline({ tree }: Props) {
  return (
    <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
      Timeline view (stub) — {tree.steps.length} step(s).
    </div>
  );
}

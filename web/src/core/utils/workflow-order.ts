import type { WorkflowStep, WorkflowVersionTree } from '@/core/types/workflow';

export function computeOrderedSteps(tree: Pick<WorkflowVersionTree, 'phases' | 'steps'>): WorkflowStep[] {
  const phaseOrder = new Map(tree.phases.map((p) => [p.uuid, p.position]));
  return [...tree.steps].sort((a, b) => {
    const pa = phaseOrder.get(a.phaseUuid) ?? 0;
    const pb = phaseOrder.get(b.phaseUuid) ?? 0;
    if (pa !== pb) return pa - pb;
    return a.position - b.position;
  });
}

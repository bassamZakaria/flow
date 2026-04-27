import type { WorkflowVersionTree, WorkflowStep, WorkflowPhase } from '@/core/types/workflow';
import { WorkflowStepBehavior } from '@/core/types/workflow';
import { Button } from '@/ui/primitives/button';
import { Input, Select } from '@/ui/primitives/input';
import { Icon } from '@/ui/atoms/icon';

interface Props {
  tree: WorkflowVersionTree;
  onChange: (next: WorkflowVersionTree) => void;
  onSelectStep: (uuid: string) => void;
  readOnly?: boolean;
}

export function WorkflowViewList({ tree, onChange, onSelectStep, readOnly = false }: Props) {
  function patchStep(uuid: string, patch: Partial<WorkflowStep>) {
    if (readOnly) return;
    onChange({ ...tree, steps: tree.steps.map(s => s.uuid === uuid ? { ...s, ...patch } : s) });
  }
  function removeStep(uuid: string) {
    if (readOnly) return;
    onChange({
      ...tree,
      steps: tree.steps.filter(s => s.uuid !== uuid),
      transitions: tree.transitions.filter(t => t.fromStepUuid !== uuid && t.toStepUuid !== uuid),
      dependencies: tree.dependencies.filter(d => d.blockerStepUuid !== uuid && d.blockedStepUuid !== uuid),
    });
  }
  function addStep(phase: WorkflowPhase) {
    if (readOnly) return;
    const newStep: WorkflowStep = {
      uuid: crypto.randomUUID(), phaseUuid: phase.uuid, name: 'New step',
      behaviorKind: WorkflowStepBehavior.Plain, position: tree.steps.length,
      config: {}, defaultEstimatedMinutes: null, defaultAssigneeRole: null,
    };
    onChange({ ...tree, steps: [...tree.steps, newStep] });
  }

  return (
    <div className="space-y-4 p-6">
      {tree.phases.map(phase => {
        const phaseSteps = tree.steps.filter(s => s.phaseUuid === phase.uuid);
        return (
          <div key={phase.uuid} className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-2 px-3 py-2" style={{ background: `${phase.color}15` }}>
              <span className="h-2 w-2 rounded-full" style={{ background: phase.color }} aria-hidden />
              <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: phase.color }}>{phase.name}</span>
              {!readOnly && (
                <Button variant="ghost" size="sm" onClick={() => addStep(phase)} className="ml-auto"><Icon name="Plus" size="xs" /> Step</Button>
              )}
            </div>
            <ul role="list" className="divide-y divide-slate-100 dark:divide-slate-800">
              {phaseSteps.map(step => (
                <li key={step.uuid} className="flex flex-wrap items-center gap-2 px-3 py-2">
                  <Icon name="GripVertical" size="xs" className="text-slate-400" />
                  <Input className="min-w-0 flex-1" value={step.name} onChange={(e) => patchStep(step.uuid, { name: e.target.value })} aria-label={`Name of ${step.name}`} disabled={readOnly} />
                  <Select className="min-w-0 w-40 shrink-0" value={step.behaviorKind}
                    onChange={(e) => patchStep(step.uuid, { behaviorKind: e.target.value as WorkflowStepBehavior })}
                    aria-label="Behavior" disabled={readOnly}>
                    <option value={WorkflowStepBehavior.Plain}>Plain</option>
                    <option value={WorkflowStepBehavior.PendingGate}>Pending Gate</option>
                    <option value={WorkflowStepBehavior.Review}>Review</option>
                    <option value={WorkflowStepBehavior.BounceCheckpoint}>Bounce</option>
                    <option value={WorkflowStepBehavior.Terminal}>Terminal</option>
                  </Select>
                  <Input className="w-20 shrink-0" type="number" min={0}
                    value={step.defaultEstimatedMinutes ?? ''}
                    onChange={(e) => patchStep(step.uuid, { defaultEstimatedMinutes: e.target.value === '' ? null : Number(e.target.value) })}
                    aria-label="Estimate" placeholder="min" disabled={readOnly} />
                  {!readOnly && (
                    <>
                      <Button variant="ghost" size="sm" onClick={() => onSelectStep(step.uuid)} aria-label="Open settings" className="shrink-0">⋯</Button>
                      <Button variant="ghost" size="sm" onClick={() => removeStep(step.uuid)} aria-label={`Delete ${step.name}`} className="shrink-0"><Icon name="Trash2" size="xs" /></Button>
                    </>
                  )}
                </li>
              ))}
              {phaseSteps.length === 0 && <li className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">No steps yet</li>}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

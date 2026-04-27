import { GripVertical, Plus, Trash2 } from 'lucide-react';
import type { WorkflowVersionTree, WorkflowStep, WorkflowPhase } from '@/core/types/workflow';
import { WorkflowStepBehavior } from '@/core/types/workflow';
import { Button } from '@/ui/primitives/button';
import { Input, Select } from '@/ui/primitives/input';

interface Props {
  tree: WorkflowVersionTree;
  onChange: (next: WorkflowVersionTree) => void;
  onSelectStep: (uuid: string) => void;
}

export function WorkflowViewList({ tree, onChange, onSelectStep }: Props) {
  function patchStep(uuid: string, patch: Partial<WorkflowStep>) {
    onChange({ ...tree, steps: tree.steps.map(s => s.uuid === uuid ? { ...s, ...patch } : s) });
  }
  function removeStep(uuid: string) {
    onChange({
      ...tree,
      steps: tree.steps.filter(s => s.uuid !== uuid),
      transitions: tree.transitions.filter(t => t.fromStepUuid !== uuid && t.toStepUuid !== uuid),
      dependencies: tree.dependencies.filter(d => d.blockerStepUuid !== uuid && d.blockedStepUuid !== uuid),
    });
  }
  function addStep(phase: WorkflowPhase) {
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
              <Button variant="ghost" size="sm" onClick={() => addStep(phase)} className="ml-auto"><Plus size={12} /> Step</Button>
            </div>
            <ul role="list" className="divide-y divide-slate-100 dark:divide-slate-800">
              {phaseSteps.map(step => (
                <li key={step.uuid} className="flex flex-wrap items-center gap-2 px-3 py-2">
                  <GripVertical size={12} className="shrink-0 text-slate-400" aria-hidden />
                  <Input className="min-w-0 flex-1" value={step.name} onChange={(e) => patchStep(step.uuid, { name: e.target.value })} aria-label={`Name of ${step.name}`} />
                  <Select className="min-w-0 w-40 shrink-0" value={step.behaviorKind}
                    onChange={(e) => patchStep(step.uuid, { behaviorKind: e.target.value as WorkflowStepBehavior })}
                    aria-label="Behavior">
                    <option value={WorkflowStepBehavior.Plain}>Plain</option>
                    <option value={WorkflowStepBehavior.PendingGate}>Pending Gate</option>
                    <option value={WorkflowStepBehavior.Review}>Review</option>
                    <option value={WorkflowStepBehavior.BounceCheckpoint}>Bounce</option>
                    <option value={WorkflowStepBehavior.Terminal}>Terminal</option>
                  </Select>
                  <Input className="w-20 shrink-0" type="number" min={0}
                    value={step.defaultEstimatedMinutes ?? ''}
                    onChange={(e) => patchStep(step.uuid, { defaultEstimatedMinutes: e.target.value === '' ? null : Number(e.target.value) })}
                    aria-label="Estimate" placeholder="min" />
                  <Button variant="ghost" size="sm" onClick={() => onSelectStep(step.uuid)} aria-label="Open settings" className="shrink-0">⋯</Button>
                  <Button variant="ghost" size="sm" onClick={() => removeStep(step.uuid)} aria-label={`Delete ${step.name}`} className="shrink-0"><Trash2 size={12} /></Button>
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

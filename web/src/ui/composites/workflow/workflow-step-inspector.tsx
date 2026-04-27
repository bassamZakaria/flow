import type { WorkflowVersionTree, WorkflowStep } from '@/core/types/workflow';
import { WorkflowStepBehavior } from '@/core/types/workflow';
import { Button } from '@/ui/primitives/button';
import { Input, Select } from '@/ui/primitives/input';
import { Icon } from '@/ui/atoms/icon';

interface Props {
  tree: WorkflowVersionTree;
  stepUuid: string;
  onChange: (next: WorkflowVersionTree) => void;
  onClose: () => void;
}

export function WorkflowStepInspector({ tree, stepUuid, onChange, onClose }: Props) {
  const step = tree.steps.find(s => s.uuid === stepUuid);
  if (!step) return null;

  function patch<K extends keyof WorkflowStep>(key: K, value: WorkflowStep[K]) {
    onChange({
      ...tree,
      steps: tree.steps.map(s => s.uuid === stepUuid ? { ...s, [key]: value } : s),
    });
  }

  function patchConfig(p: Record<string, unknown>) {
    onChange({
      ...tree,
      steps: tree.steps.map(s => s.uuid === stepUuid ? { ...s, config: { ...s.config, ...p } } : s),
    });
  }

  const otherSteps = tree.steps.filter(s => s.uuid !== stepUuid);
  const dependencies = tree.dependencies.filter(d => d.blockedStepUuid === stepUuid);

  return (
    <aside className="flex w-96 shrink-0 flex-col border-l border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900" aria-label="Step inspector">
      <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Step settings</h2>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close inspector"><Icon name="X" size="sm" /></Button>
      </header>
      <div className="flex-1 space-y-4 overflow-auto p-4">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Name</span>
          <Input value={step.name} onChange={(e) => patch('name', e.target.value)} aria-label="Step name" />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Phase</span>
          <Select value={step.phaseUuid} onChange={(e) => patch('phaseUuid', e.target.value)} aria-label="Step phase" className="w-full">
            {[...tree.phases].sort((a, b) => a.position - b.position).map((phase) => (
              <option key={phase.uuid} value={phase.uuid}>{phase.name}</option>
            ))}
          </Select>
        </label>

        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Behavior</span>
          <Select value={step.behaviorKind} onChange={(e) => patch('behaviorKind', e.target.value as WorkflowStepBehavior)} aria-label="Step behavior" className="w-full">
            <option value={WorkflowStepBehavior.Plain}>Plain</option>
            <option value={WorkflowStepBehavior.PendingGate}>Pending Gate</option>
            <option value={WorkflowStepBehavior.Review}>Review</option>
            <option value={WorkflowStepBehavior.BounceCheckpoint}>Bounce Checkpoint</option>
            <option value={WorkflowStepBehavior.Terminal}>Terminal</option>
          </Select>
        </label>

        {step.behaviorKind === WorkflowStepBehavior.BounceCheckpoint && (
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Bounce target step</span>
            <Select
              value={(step.config as { bounceTargetStepUuid?: string }).bounceTargetStepUuid ?? ''}
              onChange={(e) => patchConfig({ bounceTargetStepUuid: e.target.value })}
              aria-label="Bounce target step" className="w-full"
            >
              <option value="">— select —</option>
              {otherSteps.map(s => <option key={s.uuid} value={s.uuid}>{s.name}</option>)}
            </Select>
          </label>
        )}

        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Default estimate (minutes)</span>
          <Input
            type="number" min={0}
            value={step.defaultEstimatedMinutes ?? ''}
            onChange={(e) => patch('defaultEstimatedMinutes', e.target.value === '' ? null : Number(e.target.value))}
            aria-label="Default estimate"
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Default assignee role</span>
          <Input
            value={step.defaultAssigneeRole ?? ''}
            onChange={(e) => patch('defaultAssigneeRole', e.target.value || null)}
            aria-label="Default assignee role"
          />
        </label>

        <div>
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Depends on (must finish first)</span>
          <div className="space-y-1">
            {otherSteps.map(s => {
              const checked = dependencies.some(d => d.blockerStepUuid === s.uuid);
              return (
                <label key={s.uuid} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox" checked={checked}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...tree.dependencies, { uuid: crypto.randomUUID(), blockerStepUuid: s.uuid, blockedStepUuid: stepUuid }]
                        : tree.dependencies.filter(d => !(d.blockerStepUuid === s.uuid && d.blockedStepUuid === stepUuid));
                      onChange({ ...tree, dependencies: next });
                    }}
                  />
                  <span className="truncate">{s.name}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}

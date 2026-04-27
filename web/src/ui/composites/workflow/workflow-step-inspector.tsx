import { useEffect, useMemo, useRef } from 'react';
import clsx from 'clsx';
import type { WorkflowVersionTree, WorkflowStep, ValidationReport } from '@/core/types/workflow';
import { WorkflowStepBehavior } from '@/core/types/workflow';
import { Button } from '@/ui/primitives/button';
import { Input, Select } from '@/ui/primitives/input';
import { Icon, type IconProps } from '@/ui/atoms/icon';

interface Props {
  tree: WorkflowVersionTree;
  stepUuid: string;
  validation?: ValidationReport;
  readOnly?: boolean;
  onChange: (next: WorkflowVersionTree) => void;
  onClose: () => void;
}

const BEHAVIOR_OPTIONS: Array<{
  value: WorkflowStepBehavior;
  label: string;
  desc: string;
  iconName: IconProps['name'];
  tone: string;
}> = [
  { value: WorkflowStepBehavior.Plain, label: 'Plain', desc: 'Generic work step', iconName: 'Circle', tone: 'text-slate-600 dark:text-slate-300' },
  { value: WorkflowStepBehavior.PendingGate, label: 'Pending Gate', desc: 'Auto-skipped breadcrumb between active steps', iconName: 'Clock', tone: 'text-slate-500 dark:text-slate-400' },
  { value: WorkflowStepBehavior.Review, label: 'Review', desc: 'Opens a ReviewRound on entry', iconName: 'Eye', tone: 'text-blue-600 dark:text-blue-300' },
  { value: WorkflowStepBehavior.BounceCheckpoint, label: 'Bounce', desc: 'Exposes "send back" action; new attempt on bounce', iconName: 'RotateCcw', tone: 'text-amber-600 dark:text-amber-300' },
  { value: WorkflowStepBehavior.Terminal, label: 'Terminal', desc: 'Marks the task done; stops timer', iconName: 'CheckCircle2', tone: 'text-green-600 dark:text-green-300' },
];

export function WorkflowStepInspector({ tree, stepUuid, validation, readOnly, onChange, onClose }: Props) {
  const step = tree.steps.find(s => s.uuid === stepUuid);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Esc to close
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Auto-focus the name field when a different step is selected
  useEffect(() => {
    if (!readOnly) {
      nameInputRef.current?.focus();
      nameInputRef.current?.select();
    }
  }, [stepUuid, readOnly]);

  const errorsForStep = useMemo(
    () => (validation?.errors ?? []).filter(e => e.stepUuid === stepUuid || (!e.stepUuid && step && step.behaviorKind === WorkflowStepBehavior.BounceCheckpoint)),
    [validation, stepUuid, step],
  );

  if (!step) return null;
  const phase = tree.phases.find(p => p.uuid === step.phaseUuid);
  const otherSteps = tree.steps.filter(s => s.uuid !== stepUuid);
  const dependencies = tree.dependencies.filter(d => d.blockedStepUuid === stepUuid);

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

  function deleteStep() {
    onChange({
      ...tree,
      steps: tree.steps.filter(s => s.uuid !== stepUuid),
      transitions: tree.transitions.filter(t => t.fromStepUuid !== stepUuid && t.toStepUuid !== stepUuid),
      dependencies: tree.dependencies.filter(d => d.blockerStepUuid !== stepUuid && d.blockedStepUuid !== stepUuid),
    });
    onClose();
  }

  const orderedPhases = [...tree.phases].sort((a, b) => a.position - b.position);

  return (
    <aside
      className="flex w-[400px] shrink-0 flex-col border-l border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900"
      aria-label="Step inspector"
    >
      {/* Sticky header */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-start gap-2">
          <div className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: phase?.color ?? '#6366F1' }} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em]" style={{ color: phase?.color ?? '#6366F1' }}>
              {phase?.name ?? 'Step'}
            </p>
            <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-white">{step.name}</h2>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close inspector">
            <Icon name="X" size="sm" />
          </Button>
        </div>
        {errorsForStep.length > 0 && (
          <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] text-red-700 dark:border-red-900/40 dark:bg-red-900/20 dark:text-red-300">
            <ul className="list-disc pl-4">
              {errorsForStep.map((err, i) => <li key={i}>{err.message}</li>)}
            </ul>
          </div>
        )}
      </header>

      <div className="flex-1 space-y-5 overflow-auto p-4">
        {/* IDENTITY */}
        <Section title="Identity">
          <Field label="Name">
            <Input
              ref={nameInputRef}
              value={step.name}
              onChange={(e) => patch('name', e.target.value)}
              aria-label="Step name"
              disabled={readOnly}
            />
          </Field>
          <Field label="Phase">
            <Select
              value={step.phaseUuid}
              onChange={(e) => patch('phaseUuid', e.target.value)}
              aria-label="Step phase"
              disabled={readOnly}
              className="w-full"
            >
              {orderedPhases.map((p) => (
                <option key={p.uuid} value={p.uuid}>{p.name}</option>
              ))}
            </Select>
          </Field>
        </Section>

        {/* BEHAVIOR */}
        <Section title="Behavior" hint="What this step does in the lifecycle">
          <div className="space-y-1">
            {BEHAVIOR_OPTIONS.map((opt) => {
              const selected = step.behaviorKind === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => patch('behaviorKind', opt.value)}
                  disabled={readOnly}
                  className={clsx(
                    'flex w-full items-start gap-2 rounded-md border px-2.5 py-2 text-left transition-colors',
                    selected
                      ? 'border-brand-300 bg-brand-50 dark:border-brand-700 dark:bg-brand-900/20'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800',
                    readOnly && 'cursor-not-allowed opacity-50',
                  )}
                >
                  <Icon name={opt.iconName} size="sm" className={clsx('mt-0.5 shrink-0', opt.tone)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">{opt.label}</span>
                      {selected && <Icon name="Check" size="xs" className="text-brand-600 dark:text-brand-400" />}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{opt.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {step.behaviorKind === WorkflowStepBehavior.BounceCheckpoint && (
            <Field label="Bounce target step" hint="The step the task returns to when bounced">
              <Select
                value={(step.config as { bounceTargetStepUuid?: string }).bounceTargetStepUuid ?? ''}
                onChange={(e) => patchConfig({ bounceTargetStepUuid: e.target.value })}
                aria-label="Bounce target step"
                disabled={readOnly}
                className="w-full"
              >
                <option value="">— select a step —</option>
                {otherSteps.map(s => <option key={s.uuid} value={s.uuid}>{s.name}</option>)}
              </Select>
            </Field>
          )}
        </Section>

        {/* TIMING & ASSIGNMENT */}
        <Section title="Timing & assignment">
          <Field label="Default estimate" hint="Minutes — applied to new tasks">
            <Input
              type="number"
              min={0}
              value={step.defaultEstimatedMinutes ?? ''}
              onChange={(e) => patch('defaultEstimatedMinutes', e.target.value === '' ? null : Number(e.target.value))}
              aria-label="Default estimate"
              placeholder="e.g. 60"
              disabled={readOnly}
            />
          </Field>
          <Field label="Default assignee role" hint="Free-text role hint (e.g. designer, engineer)">
            <Input
              value={step.defaultAssigneeRole ?? ''}
              onChange={(e) => patch('defaultAssigneeRole', e.target.value || null)}
              aria-label="Default assignee role"
              placeholder="e.g. engineer"
              disabled={readOnly}
            />
          </Field>
        </Section>

        {/* DEPENDENCIES */}
        <Section title="Dependencies" hint="Steps that must finish before this one can become Active">
          {otherSteps.length === 0 ? (
            <p className="text-[11px] italic text-slate-500 dark:text-slate-400">No other steps to depend on yet.</p>
          ) : (
            <ul className="max-h-[180px] space-y-0.5 overflow-auto rounded-md border border-slate-200 p-1 dark:border-slate-700">
              {otherSteps.map(s => {
                const checked = dependencies.some(d => d.blockerStepUuid === s.uuid);
                return (
                  <li key={s.uuid}>
                    <label
                      className={clsx(
                        'flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs transition-colors',
                        checked
                          ? 'bg-brand-50 dark:bg-brand-900/20'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800',
                        readOnly && 'cursor-not-allowed opacity-60',
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={readOnly}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...tree.dependencies, { uuid: crypto.randomUUID(), blockerStepUuid: s.uuid, blockedStepUuid: stepUuid }]
                            : tree.dependencies.filter(d => !(d.blockerStepUuid === s.uuid && d.blockedStepUuid === stepUuid));
                          onChange({ ...tree, dependencies: next });
                        }}
                      />
                      <span className="truncate">{s.name}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>

      {/* Sticky footer */}
      {!readOnly && (
        <footer className="border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (window.confirm(`Delete step "${step.name}"?`)) deleteStep();
            }}
            className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20"
          >
            <Icon name="Trash2" size="xs" /> Delete step
          </Button>
        </footer>
      )}
    </aside>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
        {title}
      </h3>
      {hint && <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>}
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">{label}</span>
      {hint && <span className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">{hint}</span>}
      {children}
    </label>
  );
}

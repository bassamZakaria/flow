import { useEffect, useMemo, useRef, useState } from 'react';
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
}> = [
  { value: WorkflowStepBehavior.Plain, label: 'Step', desc: 'Normal work step', iconName: 'Circle' },
  { value: WorkflowStepBehavior.PendingGate, label: 'Gate', desc: 'Waiting / auto-skipped inside this phase', iconName: 'Clock' },
  { value: WorkflowStepBehavior.Dwell, label: 'Dwell', desc: 'Task waits here for a duration', iconName: 'Hourglass' },
  { value: WorkflowStepBehavior.BounceCheckpoint, label: 'Bounce', desc: 'Send the task back to an earlier phase', iconName: 'RotateCcw' },
];

// System behaviors are still recognized when set on a step (e.g. seeded
// workflows have Review / Terminal), but the editor only lets users choose
// from the simplified set above.
const SYSTEM_BEHAVIOR_LABEL: Partial<Record<WorkflowStepBehavior, { label: string; desc: string; iconName: IconProps['name'] }>> = {
  [WorkflowStepBehavior.Review]: { label: 'Review (system)', desc: 'Opens a review round — managed by the system', iconName: 'Eye' },
  [WorkflowStepBehavior.Terminal]: { label: 'Terminal (system)', desc: 'Marks the task done — every workflow has exactly one', iconName: 'CheckCircle2' },
};

export function WorkflowStepInspector({ tree, stepUuid, validation, readOnly, onChange, onClose }: Props) {
  const step = tree.steps.find(s => s.uuid === stepUuid);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [depQuery, setDepQuery] = useState('');

  // Esc to close
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && document.activeElement?.tagName !== 'INPUT') onClose();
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
    () => (validation?.errors ?? []).filter(e => e.stepUuid === stepUuid),
    [validation, stepUuid],
  );

  if (!step) return null;
  const phase = tree.phases.find(p => p.uuid === step.phaseUuid);
  const phaseColor = phase?.color ?? '#6366F1';
  const otherSteps = tree.steps.filter(s => s.uuid !== stepUuid);
  const dependencies = tree.dependencies.filter(d => d.blockedStepUuid === stepUuid);
  const filteredDepCandidates = otherSteps.filter(s =>
    !depQuery ? true : s.name.toLowerCase().includes(depQuery.toLowerCase()),
  );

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
      className="flex w-[400px] shrink-0 flex-col border-l border-slate-200 bg-slate-50 shadow-[-4px_0_12px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-950"
      aria-label="Step inspector"
    >
      {/* Phase accent stripe */}
      <div className="h-1 w-full" style={{ background: phaseColor }} aria-hidden />

      {/* Sticky header */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 px-5 py-3.5 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/95">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: phaseColor }}>
              {phase?.name ?? 'Step'}
            </p>
            <h2 className="truncate text-[13px] font-semibold leading-tight text-slate-900 dark:text-white">
              {step.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            title="Close (Esc)"
            className="-mr-1 inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <Icon name="X" size="sm" />
          </button>
        </div>
        {errorsForStep.length > 0 && (
          <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700 dark:border-red-900/40 dark:bg-red-900/20 dark:text-red-300">
            <ul className="list-disc pl-3.5 space-y-0.5">
              {errorsForStep.map((err, i) => <li key={i}>{err.message}</li>)}
            </ul>
          </div>
        )}
      </header>

      <div className="flex-1 space-y-6 overflow-auto px-5 py-5">
        {/* IDENTITY */}
        <Section title="Identity">
          <Field label="Name">
            <Input
              ref={nameInputRef}
              value={step.name}
              onChange={(e) => patch('name', e.target.value)}
              aria-label="Step name"
              disabled={readOnly}
              className="text-sm"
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
        <Section title="Behavior" hint="Pick what this step does">
          <div className="grid grid-cols-2 gap-1.5">
            {BEHAVIOR_OPTIONS.map((opt) => {
              const selected = step.behaviorKind === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => patch('behaviorKind', opt.value)}
                  disabled={readOnly}
                  className={clsx(
                    'group relative flex flex-col gap-0.5 rounded-lg border p-2 text-left transition-all duration-150',
                    selected
                      ? 'border-brand-300 bg-brand-50 shadow-sm dark:border-brand-700 dark:bg-brand-900/30'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600 dark:hover:bg-slate-800',
                    readOnly && 'cursor-not-allowed opacity-60',
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    <Icon
                      name={opt.iconName}
                      size="xs"
                      className={selected ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400 dark:text-slate-500'}
                    />
                    <span className={clsx(
                      'text-[11px] font-semibold',
                      selected ? 'text-brand-700 dark:text-brand-300' : 'text-slate-700 dark:text-slate-200',
                    )}>
                      {opt.label}
                    </span>
                    {selected && (
                      <Icon name="Check" size="xs" className="ml-auto text-brand-600 dark:text-brand-400" />
                    )}
                  </div>
                  <p className="text-[10px] leading-tight text-slate-500 dark:text-slate-400">
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* System behavior badge (Review / Terminal) — read-only acknowledgement */}
          {SYSTEM_BEHAVIOR_LABEL[step.behaviorKind] && (
            <div className="mt-2 rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
              <div className="flex items-center gap-1.5">
                <Icon name={SYSTEM_BEHAVIOR_LABEL[step.behaviorKind]!.iconName} size="xs" className="text-slate-500 dark:text-slate-400" />
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  {SYSTEM_BEHAVIOR_LABEL[step.behaviorKind]!.label}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                {SYSTEM_BEHAVIOR_LABEL[step.behaviorKind]!.desc}
              </p>
            </div>
          )}

          {step.behaviorKind === WorkflowStepBehavior.BounceCheckpoint && (() => {
            const orderedPhasesAll = [...tree.phases].sort((a, b) => a.position - b.position);
            const currentPhasePos = phase?.position ?? Number.MAX_SAFE_INTEGER;
            // Earlier phases only (lower position than this step's phase)
            const earlierPhases = orderedPhasesAll.filter(p => p.position < currentPhasePos);
            const targetStepUuid = (step.config as { bounceTargetStepUuid?: string }).bounceTargetStepUuid;
            const targetStep = tree.steps.find(s => s.uuid === targetStepUuid);
            const targetPhaseUuid = targetStep?.phaseUuid ?? '';

            function pickPhase(phaseUuid: string) {
              if (!phaseUuid) {
                patchConfig({ bounceTargetStepUuid: '' });
                return;
              }
              // Resolve to the FIRST step of the chosen phase (by position).
              const firstStep = tree.steps
                .filter(s => s.phaseUuid === phaseUuid)
                .sort((a, b) => a.position - b.position)[0];
              if (firstStep) patchConfig({ bounceTargetStepUuid: firstStep.uuid });
            }

            return (
              <Field label="Back to phase" hint="Bouncing returns the task to the start of this phase">
                {earlierPhases.length === 0 ? (
                  <p className="rounded border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-700 dark:border-amber-900/40 dark:bg-amber-900/20 dark:text-amber-300">
                    No earlier phase to bounce to. Move this step to a later phase first.
                  </p>
                ) : (
                  <Select
                    value={targetPhaseUuid}
                    onChange={(e) => pickPhase(e.target.value)}
                    aria-label="Bounce target phase"
                    disabled={readOnly}
                    className="w-full"
                  >
                    <option value="">— select a phase —</option>
                    {earlierPhases.map(p => <option key={p.uuid} value={p.uuid}>{p.name}</option>)}
                  </Select>
                )}
              </Field>
            );
          })()}
        </Section>

        {/* DWELL — only the dwell behavior carries explicit timing/role overrides */}
        {step.behaviorKind === WorkflowStepBehavior.Dwell && (
          <Section title="Dwell" hint="The task waits here. Set how long, and who's responsible during the wait.">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Duration">
                <div className="relative">
                  <Input
                    type="number"
                    min={0}
                    value={step.defaultEstimatedMinutes ?? ''}
                    onChange={(e) => patch('defaultEstimatedMinutes', e.target.value === '' ? null : Number(e.target.value))}
                    aria-label="Dwell duration"
                    placeholder="60"
                    disabled={readOnly}
                    className="pr-8 text-sm"
                  />
                  <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-medium text-slate-400">
                    min
                  </span>
                </div>
              </Field>
              <Field label="Role">
                <Input
                  value={step.defaultAssigneeRole ?? ''}
                  onChange={(e) => patch('defaultAssigneeRole', e.target.value || null)}
                  aria-label="Default assignee role"
                  placeholder="engineer"
                  disabled={readOnly}
                  className="text-sm"
                />
              </Field>
            </div>
          </Section>
        )}

        {/* DEPENDENCIES */}
        <Section title="Dependencies" hint="Must finish before this step can become Active">
          {otherSteps.length === 0 ? (
            <div className="rounded-md border border-dashed border-slate-200 px-3 py-4 text-center dark:border-slate-700">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                No other steps to depend on yet.
              </p>
            </div>
          ) : (
            <>
              {otherSteps.length > 6 && (
                <div className="relative mb-1.5">
                  <Icon
                    name="Search"
                    size="xs"
                    className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <Input
                    value={depQuery}
                    onChange={(e) => setDepQuery(e.target.value)}
                    placeholder="Search steps…"
                    aria-label="Search dependency candidates"
                    className="pl-7 text-xs"
                  />
                </div>
              )}
              <ul className="max-h-[200px] space-y-0.5 overflow-auto rounded-md border border-slate-200 p-1 dark:border-slate-700">
                {filteredDepCandidates.length === 0 ? (
                  <li className="px-2 py-1.5 text-[11px] italic text-slate-500 dark:text-slate-400">
                    No matching steps.
                  </li>
                ) : (
                  filteredDepCandidates.map(s => {
                    const checked = dependencies.some(d => d.blockerStepUuid === s.uuid);
                    const sPhase = tree.phases.find(p => p.uuid === s.phaseUuid);
                    return (
                      <li key={s.uuid}>
                        <label
                          className={clsx(
                            'flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs transition-colors',
                            checked
                              ? 'bg-brand-50 text-brand-900 dark:bg-brand-900/30 dark:text-brand-200'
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
                            className="h-3.5 w-3.5 rounded border-slate-300"
                          />
                          {sPhase && (
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ background: sPhase.color }}
                              aria-hidden
                            />
                          )}
                          <span className="truncate">{s.name}</span>
                        </label>
                      </li>
                    );
                  })
                )}
              </ul>
            </>
          )}
        </Section>
      </div>

      {/* Sticky footer */}
      {!readOnly && (
        <footer className="border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-slate-400 dark:text-slate-500">
              <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 text-[9px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Esc
              </kbd>{' '}
              to close
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (window.confirm(`Delete step "${step.name}"?`)) deleteStep();
              }}
              className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20"
            >
              <Icon name="Trash2" size="xs" /> Delete
            </Button>
          </div>
        </footer>
      )}
    </aside>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
        {title}
      </h3>
      {hint && <p className="mb-2.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>}
      <div className={clsx('space-y-3', !hint && 'mt-2')}>{children}</div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-[11px] font-medium text-slate-700 dark:text-slate-300">{label}</span>
      {hint && <span className="mb-1 block text-[10px] text-slate-500 dark:text-slate-400">{hint}</span>}
      {children}
    </label>
  );
}

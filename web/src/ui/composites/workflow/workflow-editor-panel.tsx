import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import {
  WorkflowStepBehavior,
  type Workflow,
  type WorkflowVersionTree,
  type WorkflowPhase,
  type WorkflowStep,
  type ValidationReport,
} from '@/core/types/workflow';
import { Button } from '@/ui/primitives/button';
import { Input, Select } from '@/ui/primitives/input';
import { Switch } from '@/ui/primitives/switch';
import { Checkbox } from '@/ui/primitives/checkbox';
import { Icon, type IconProps } from '@/ui/atoms/icon';
import { Text } from '@/ui/atoms/text';
import { VisuallyHidden } from '@/ui/atoms/visually-hidden';
import { useConfirm } from '@/ui/composites/shared/confirm-dialog';
import { paletteColors } from '@/ui/tokens';
import { MoveDirection, canMoveStep, moveStepBy, normalizePositions, reorderStep, toggleConnection } from '@/core/utils/workflow-reorder';
import { computeOrderedSteps } from '@/core/utils/workflow-order';

const NEW_PHASE = '__new__';

const BEHAVIOR_OPTIONS: Array<{ value: WorkflowStepBehavior; label: string; iconName: IconProps['name']; tone: string }> = [
  { value: WorkflowStepBehavior.Plain, label: 'Step', iconName: 'Circle', tone: 'text-slate-600 dark:text-slate-300' },
  { value: WorkflowStepBehavior.Gate, label: 'Gate', iconName: 'Clock', tone: 'text-slate-500 dark:text-slate-400' },
  { value: WorkflowStepBehavior.Terminal, label: 'Final', iconName: 'CheckCircle2', tone: 'text-emerald-600 dark:text-emerald-300' },
];

interface Props {
  workflow: Workflow;
  tree: WorkflowVersionTree;
  validation?: ValidationReport;
  readOnly?: boolean;
  onChange: (next: WorkflowVersionTree) => void;
  onEnforceConnections: (enabled: boolean) => void;
  onAutoMigrateOnPublish: (enabled: boolean) => void;
  selectedStepUuid: string | null;
  onSelectStep: (uuid: string | null) => void;
}

type FocusFn = (keys: string[]) => void;
type AnnounceFn = (message: string) => void;

function useFocusAfterRender(deps: unknown) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [keys, setKeys] = useState<string[] | null>(null);
  useEffect(() => {
    if (!keys || !containerRef.current) return;
    for (const key of keys) {
      const el = containerRef.current.querySelector<HTMLElement>(`[data-focus="${key}"]:not(:disabled)`);
      if (el) {
        el.focus();
        break;
      }
    }
    setKeys(null);
  }, [keys, deps]);
  return { containerRef, focus: setKeys as FocusFn };
}

const moveKey = (id: string, direction: MoveDirection) => `${id}:${direction}`;
const editPhaseKey = (id: string) => `edit:${id}`;
const addStageKey = (phaseId: string) => `add-stage:${phaseId}`;
const ADD_PHASE_KEY = 'add-phase';
const NEW_PHASE_NAME_KEY = 'new-phase-name';
const otherDirection = (direction: MoveDirection) =>
  direction === MoveDirection.Up ? MoveDirection.Down : MoveDirection.Up;

export function WorkflowEditorPanel({ workflow, tree, validation, readOnly, onChange, onEnforceConnections, onAutoMigrateOnPublish, selectedStepUuid, onSelectStep }: Props) {
  const orderedPhases = useMemo(
    () => [...tree.phases].sort((a, b) => a.position - b.position),
    [tree.phases],
  );
  const { containerRef, focus } = useFocusAfterRender(tree);
  const [announcement, setAnnouncement] = useState('');

  return (
    <div ref={containerRef} className="mx-auto w-full max-w-3xl space-y-6 px-4 py-5 sm:px-6">
      <VisuallyHidden aria-live="polite">{announcement}</VisuallyHidden>
      <div className="space-y-3 rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
        <SettingRow
          label="Enforce connections"
          hint="When on, tasks can only move to the next stage or a stage listed under “Can move to”. People who can manage workflows can override a move."
        >
          <Switch
            checked={workflow.enforceConnections}
            onChange={onEnforceConnections}
            disabled={readOnly}
            aria-label="Enforce connections"
          />
        </SettingRow>
        <SettingRow
          label="Auto-migrate tasks on publish"
          hint="When on, publishing moves existing tasks to the new version if their current stage still exists."
        >
          <Switch
            checked={workflow.autoMigrateOnPublish}
            onChange={onAutoMigrateOnPublish}
            aria-label="Auto-migrate tasks on publish"
          />
        </SettingRow>
      </div>
      <PhasesSection tree={tree} orderedPhases={orderedPhases} onChange={onChange} readOnly={readOnly} focus={focus} announce={setAnnouncement} />
      <StagesSection
        workflow={workflow}
        tree={tree}
        orderedPhases={orderedPhases}
        validation={validation}
        readOnly={readOnly}
        onChange={onChange}
        selectedStepUuid={selectedStepUuid}
        onSelectStep={onSelectStep}
        focus={focus}
        announce={setAnnouncement}
      />
    </div>
  );
}

function SettingRow({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <div className="shrink-0 pt-0.5">{children}</div>
      <div className="min-w-0">
        <Text variant="label" tone="default">{label}</Text>
        <p className="text-tiny text-slate-500 dark:text-slate-400">{hint}</p>
      </div>
    </div>
  );
}

function MoveButtons({
  id, label, canUp, canDown, onMove,
}: {
  id: string;
  label: string;
  canUp: boolean;
  canDown: boolean;
  onMove: (direction: MoveDirection) => void;
}) {
  return (
    <div className="flex shrink-0 items-center">
      <IconButton data-focus={moveKey(id, MoveDirection.Up)} disabled={!canUp} onClick={() => onMove(MoveDirection.Up)} aria-label={`Move ${label} up`} title="Move up">
        <Icon name="ArrowUp" size="xs" />
      </IconButton>
      <IconButton data-focus={moveKey(id, MoveDirection.Down)} disabled={!canDown} onClick={() => onMove(MoveDirection.Down)} aria-label={`Move ${label} down`} title="Move down">
        <Icon name="ArrowDown" size="xs" />
      </IconButton>
    </div>
  );
}

function PhasesSection({
  tree, orderedPhases, onChange, readOnly, focus, announce,
}: {
  tree: WorkflowVersionTree;
  orderedPhases: WorkflowPhase[];
  onChange: (next: WorkflowVersionTree) => void;
  readOnly?: boolean;
  focus: FocusFn;
  announce: AnnounceFn;
}) {
  const [editingUuid, setEditingUuid] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftColor, setDraftColor] = useState<string>(paletteColors[0]);
  const confirm = useConfirm();

  function startCreate() {
    setEditingUuid(NEW_PHASE);
    setDraftName('');
    setDraftColor(paletteColors[orderedPhases.length % paletteColors.length]);
  }

  function startEdit(phase: WorkflowPhase) {
    setEditingUuid(phase.uuid);
    setDraftName(phase.name);
    setDraftColor(phase.color);
  }

  function closeEditor(focusUuid: string | null) {
    setEditingUuid(null);
    focus(focusUuid ? [editPhaseKey(focusUuid), ADD_PHASE_KEY] : [ADD_PHASE_KEY]);
  }

  function cancelEdit() {
    closeEditor(editingUuid === NEW_PHASE ? null : editingUuid);
  }

  function commit() {
    const name = draftName.trim();
    if (!name) return;
    if (editingUuid === NEW_PHASE) {
      const uuid = crypto.randomUUID();
      onChange(normalizePositions({
        ...tree,
        phases: [...tree.phases, { uuid, name, color: draftColor, position: Number.MAX_SAFE_INTEGER }],
      }));
      closeEditor(uuid);
    } else if (editingUuid) {
      onChange({
        ...tree,
        phases: tree.phases.map(p => p.uuid === editingUuid ? { ...p, name, color: draftColor } : p),
      });
      closeEditor(editingUuid);
    }
  }

  function move(phase: WorkflowPhase, direction: MoveDirection) {
    const from = orderedPhases.findIndex(p => p.uuid === phase.uuid);
    const to = direction === MoveDirection.Up ? from - 1 : from + 1;
    if (to < 0 || to >= orderedPhases.length) return;
    const next = [...orderedPhases];
    [next[from], next[to]] = [next[to], next[from]];
    const positionByUuid = new Map(next.map((p, i) => [p.uuid, i]));
    onChange(normalizePositions({
      ...tree,
      phases: tree.phases.map(p => ({ ...p, position: positionByUuid.get(p.uuid) ?? p.position })),
    }));
    focus([moveKey(phase.uuid, direction), moveKey(phase.uuid, otherDirection(direction))]);
    announce(`Phase ${phase.name} moved to position ${to + 1} of ${orderedPhases.length}`);
  }

  async function deletePhase(phase: WorkflowPhase) {
    const stepsInPhase = tree.steps.filter(s => s.phaseUuid === phase.uuid);
    if (stepsInPhase.length > 0) {
      const ok = await confirm({
        title: `Delete "${phase.name}"?`,
        message: `This also removes its ${stepsInPhase.length} stage(s) and any connections to them.`,
        confirmLabel: 'Delete',
        danger: true,
      });
      if (!ok) return;
    }
    const removed = new Set(stepsInPhase.map(s => s.uuid));
    onChange(normalizePositions({
      ...tree,
      phases: tree.phases.filter(x => x.uuid !== phase.uuid),
      steps: tree.steps.filter(s => !removed.has(s.uuid)),
      connections: tree.connections.filter(c => !removed.has(c.fromStepUuid) && !removed.has(c.toStepUuid)),
    }));
    if (editingUuid === phase.uuid) setEditingUuid(null);
    focus([ADD_PHASE_KEY, NEW_PHASE_NAME_KEY]);
    announce(`Phase ${phase.name} deleted`);
  }

  return (
    <Section title="Phases" hint="High-level groups of stages, shown as colored bands on boards.">
      <ul className="space-y-1.5">
        {orderedPhases.map((phase, index) => {
          const stepCount = tree.steps.filter(s => s.phaseUuid === phase.uuid).length;
          return (
            <li key={phase.uuid}>
              {editingUuid === phase.uuid ? (
                <PhaseEditor
                  name={draftName} color={draftColor}
                  onName={setDraftName} onColor={setDraftColor}
                  onCancel={cancelEdit} onSave={commit}
                />
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-2 dark:border-slate-700 dark:bg-slate-900">
                  {!readOnly && (
                    <MoveButtons
                      id={phase.uuid} label={`phase ${phase.name}`}
                      canUp={index > 0} canDown={index < orderedPhases.length - 1}
                      onMove={(direction) => move(phase, direction)}
                    />
                  )}
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: phase.color }} aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-white">{phase.name}</span>
                  <span className="shrink-0 text-2xs text-slate-400 dark:text-slate-500">
                    {stepCount} stage{stepCount === 1 ? '' : 's'}
                  </span>
                  {!readOnly && (
                    <div className="flex shrink-0 items-center gap-0.5">
                      <IconButton data-focus={editPhaseKey(phase.uuid)} onClick={() => startEdit(phase)} aria-label={`Edit phase ${phase.name}`} title="Edit">
                        <Icon name="Pencil" size="xs" />
                      </IconButton>
                      <IconButton
                        onClick={() => deletePhase(phase)} aria-label={`Delete phase ${phase.name}`} title="Delete"
                        className="hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30"
                      >
                        <Icon name="Trash2" size="xs" />
                      </IconButton>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {!readOnly && (editingUuid === NEW_PHASE ? (
        <div className="mt-1.5">
          <PhaseEditor
            name={draftName} color={draftColor}
            onName={setDraftName} onColor={setDraftColor}
            onCancel={cancelEdit} onSave={commit} isNew
          />
        </div>
      ) : (
        <Button data-focus={ADD_PHASE_KEY} variant="secondary" size="sm" onClick={startCreate} className="mt-1.5 w-full justify-center whitespace-nowrap">
          <Icon name="Plus" size="xs" /> Add phase
        </Button>
      ))}
    </Section>
  );
}

function PhaseEditor({
  name, color, onName, onColor, onCancel, onSave, isNew = false,
}: {
  name: string; color: string;
  onName: (v: string) => void; onColor: (v: string) => void;
  onCancel: () => void; onSave: () => void; isNew?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2.5 dark:border-brand-700 dark:bg-brand-900/20">
      <div className="flex items-center gap-2">
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
        <Input
          value={name} onChange={(e) => onName(e.target.value)}
          placeholder={isNew ? 'New phase name' : 'Phase name'}
          aria-label="Phase name"
          data-focus={isNew ? NEW_PHASE_NAME_KEY : undefined}
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); onSave(); }
            if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
          }}
          className="text-sm"
        />
      </div>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Phase color">
        {paletteColors.map((swatch) => (
          <button
            key={swatch} type="button" onClick={() => onColor(swatch)}
            role="radio" aria-checked={color === swatch} aria-label={`Color ${swatch}`}
            className={clsx('h-6 w-6 rounded-full transition-transform', color === swatch && 'scale-110 ring-2 ring-slate-900 ring-offset-1 ring-offset-white dark:ring-white dark:ring-offset-slate-900')}
            style={{ background: swatch }}
          />
        ))}
      </div>
      <div className="flex justify-end gap-2 pt-0.5">
        <Button variant="ghost" size="sm" onClick={onCancel} className="whitespace-nowrap">Cancel</Button>
        <Button size="sm" onClick={onSave} disabled={!name.trim()} className="whitespace-nowrap">{isNew ? 'Add' : 'Save'}</Button>
      </div>
    </div>
  );
}

function StagesSection({
  workflow, tree, orderedPhases, validation, readOnly, onChange, selectedStepUuid, onSelectStep, focus, announce,
}: {
  workflow: Workflow;
  tree: WorkflowVersionTree;
  orderedPhases: WorkflowPhase[];
  validation?: ValidationReport;
  readOnly?: boolean;
  onChange: (next: WorkflowVersionTree) => void;
  selectedStepUuid: string | null;
  onSelectStep: (uuid: string | null) => void;
  focus: FocusFn;
  announce: AnnounceFn;
}) {
  const ordered = useMemo(() => computeOrderedSteps(tree), [tree]);

  function addStep(phaseUuid: string) {
    const newStep: WorkflowStep = {
      uuid: crypto.randomUUID(),
      phaseUuid,
      name: 'New stage',
      behaviorKind: WorkflowStepBehavior.Plain,
      position: tree.steps.length,
      config: {},
    };
    const appended = { ...tree, steps: [...tree.steps, newStep] };
    const placed = reorderStep(appended, newStep.uuid, phaseUuid, Number.MAX_SAFE_INTEGER);
    onChange({ ...appended, steps: placed.steps, connections: placed.connections });
    onSelectStep(newStep.uuid);
  }

  function move(step: WorkflowStep, direction: MoveDirection) {
    const result = moveStepBy(tree, step.uuid, direction);
    if (result.steps === tree.steps) return;
    onChange({ ...tree, steps: result.steps, connections: result.connections });
    focus([moveKey(step.uuid, direction), moveKey(step.uuid, otherDirection(direction))]);
    const moved = result.steps.find(s => s.uuid === step.uuid)!;
    const inPhase = result.steps.filter(s => s.phaseUuid === moved.phaseUuid).sort((a, b) => a.position - b.position);
    const phaseName = tree.phases.find(p => p.uuid === moved.phaseUuid)?.name ?? '';
    announce(`${step.name} moved to ${phaseName}, position ${inPhase.findIndex(s => s.uuid === step.uuid) + 1} of ${inPhase.length}`);
  }

  return (
    <Section title="Stages" hint="Tasks move through stages in this order. Expand a stage to rename it, change its phase, or allow extra moves.">
      {orderedPhases.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-300 px-3 py-4 text-center text-tiny italic text-slate-500 dark:border-slate-700 dark:text-slate-400">
          Add a phase first.
        </p>
      ) : (
        <div className="space-y-4">
          {orderedPhases.map((phase) => {
            const phaseSteps = ordered.filter(s => s.phaseUuid === phase.uuid);
            return (
              <div key={phase.uuid}>
                <div className="flex items-center gap-2 px-1 pb-1.5">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: phase.color }} aria-hidden />
                  <h3 className="min-w-0 truncate text-2xs font-bold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-300">
                    {phase.name}
                  </h3>
                  <span className="shrink-0 text-2xs text-slate-400 dark:text-slate-500">{phaseSteps.length}</span>
                  {!readOnly && (
                    <Button
                      data-focus={addStageKey(phase.uuid)}
                      variant="ghost" size="sm" onClick={() => addStep(phase.uuid)}
                      aria-label={`Add stage to ${phase.name}`}
                      className="ml-auto shrink-0 whitespace-nowrap"
                    >
                      <Icon name="Plus" size="xs" /> Stage
                    </Button>
                  )}
                </div>
                <ul className="space-y-1.5">
                  {phaseSteps.map((step) => (
                    <li key={step.uuid}>
                      <StageCard
                        workflow={workflow} tree={tree} step={step} ordered={ordered}
                        validation={validation} readOnly={readOnly}
                        expanded={selectedStepUuid === step.uuid}
                        onToggle={() => onSelectStep(selectedStepUuid === step.uuid ? null : step.uuid)}
                        onChange={onChange}
                        onDeleted={() => {
                          onSelectStep(null);
                          focus([addStageKey(phase.uuid)]);
                          announce(`Stage ${step.name} deleted`);
                        }}
                        canUp={canMoveStep(tree, step.uuid, MoveDirection.Up)}
                        canDown={canMoveStep(tree, step.uuid, MoveDirection.Down)}
                        onMove={(direction) => move(step, direction)}
                      />
                    </li>
                  ))}
                  {phaseSteps.length === 0 && (
                    <li className="rounded-md border border-dashed border-slate-200 px-3 py-2 text-center text-tiny italic text-slate-400 dark:border-slate-700 dark:text-slate-500">
                      No stages in this phase.
                    </li>
                  )}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}

function StageCard({
  workflow, tree, step, ordered, validation, readOnly, expanded, onToggle, onChange, onDeleted, canUp, canDown, onMove,
}: {
  workflow: Workflow;
  tree: WorkflowVersionTree;
  step: WorkflowStep;
  ordered: WorkflowStep[];
  validation?: ValidationReport;
  readOnly?: boolean;
  expanded: boolean;
  onToggle: () => void;
  onChange: (next: WorkflowVersionTree) => void;
  onDeleted: () => void;
  canUp: boolean;
  canDown: boolean;
  onMove: (direction: MoveDirection) => void;
}) {
  const errors = (validation?.errors ?? []).filter(e => e.stepUuid === step.uuid);
  const hasError = errors.length > 0;
  const confirm = useConfirm();
  const detailsId = `stage-details-${step.uuid}`;
  const beh = BEHAVIOR_OPTIONS.find(b => b.value === step.behaviorKind);

  function patch<K extends keyof WorkflowStep>(key: K, value: WorkflowStep[K]) {
    onChange({
      ...tree,
      steps: tree.steps.map(s => s.uuid === step.uuid ? { ...s, [key]: value } : s),
    });
  }

  function changePhase(phaseUuid: string) {
    const result = reorderStep(tree, step.uuid, phaseUuid, Number.MAX_SAFE_INTEGER);
    onChange({ ...tree, steps: result.steps, connections: result.connections });
  }

  async function deleteStep() {
    const ok = await confirm({
      title: `Delete stage "${step.name}"?`,
      message: 'This also removes any connections to or from it.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    onChange({
      ...tree,
      steps: tree.steps.filter(s => s.uuid !== step.uuid),
      connections: tree.connections.filter(c => c.fromStepUuid !== step.uuid && c.toStepUuid !== step.uuid),
    });
    onDeleted();
  }

  return (
    <div className={clsx(
      'overflow-hidden rounded-lg border bg-white dark:bg-slate-900',
      expanded ? 'border-brand-300 shadow-sm dark:border-brand-700' : 'border-slate-200 dark:border-slate-700',
      hasError && 'ring-1 ring-red-300 dark:ring-red-800',
    )}>
      <div className="flex items-center gap-1 px-1.5 py-1.5">
        {!readOnly && (
          <MoveButtons id={step.uuid} label={`stage ${step.name}`} canUp={canUp} canDown={canDown} onMove={onMove} />
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={detailsId}
          className="flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-1 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Icon name={expanded ? 'ChevronDown' : 'ChevronRight'} size="xs" className="shrink-0 text-slate-400" />
          <span className="min-w-0 truncate text-stat font-semibold text-slate-900 dark:text-white">{step.name}</span>
          {beh && (
            <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-2xs text-slate-500 dark:text-slate-400">
              <Icon name={beh.iconName} size="xs" className={beh.tone} />
              {beh.label}
            </span>
          )}
          {hasError && (
            <span className="inline-flex shrink-0 items-center text-red-600 dark:text-red-400" aria-label="Has validation errors">
              <Icon name="AlertCircle" size="xs" />
            </span>
          )}
        </button>
      </div>

      {expanded && (
        <div id={detailsId} className="space-y-4 border-t border-slate-200 px-3 py-3 dark:border-slate-700">
          {hasError && (
            <ul className="rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-tiny text-red-700 dark:border-red-900/40 dark:bg-red-900/20 dark:text-red-300">
              {errors.map((err, i) => <li key={i}>· {err.message}</li>)}
            </ul>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name">
              <Input
                value={step.name} onChange={(e) => patch('name', e.target.value)}
                disabled={readOnly} aria-label="Stage name" className="text-sm"
              />
            </Field>
            <Field label="Phase">
              <Select
                value={step.phaseUuid} onChange={(e) => changePhase(e.target.value)}
                disabled={readOnly} aria-label="Stage phase" className="w-full min-w-0"
              >
                {[...tree.phases].sort((a, b) => a.position - b.position).map(p => (
                  <option key={p.uuid} value={p.uuid}>{p.name}</option>
                ))}
              </Select>
            </Field>
          </div>

          <fieldset>
            <legend className="mb-1 block text-tiny font-medium text-slate-700 dark:text-slate-300">Behavior</legend>
            <div className="grid grid-cols-3 gap-1.5">
              {BEHAVIOR_OPTIONS.map(opt => {
                const selected = step.behaviorKind === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => patch('behaviorKind', opt.value)}
                    disabled={readOnly}
                    aria-pressed={selected}
                    className={clsx(
                      'flex items-center justify-center gap-1 whitespace-nowrap rounded-md border px-2 py-1.5 text-tiny font-semibold transition-colors',
                      selected
                        ? 'border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-700 dark:bg-brand-900/30 dark:text-brand-300'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800',
                      readOnly && 'cursor-not-allowed opacity-60',
                    )}
                  >
                    <Icon name={opt.iconName} size="xs" className={selected ? '' : opt.tone} />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <CanMoveToField workflow={workflow} tree={tree} step={step} ordered={ordered} readOnly={readOnly} onChange={onChange} />

          {!readOnly && (
            <div className="flex justify-end">
              <Button
                variant="ghost" size="sm" onClick={deleteStep}
                className="whitespace-nowrap text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20"
              >
                <Icon name="Trash2" size="xs" /> Delete stage
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CanMoveToField({
  workflow, tree, step, ordered, readOnly, onChange,
}: {
  workflow: Workflow;
  tree: WorkflowVersionTree;
  step: WorkflowStep;
  ordered: WorkflowStep[];
  readOnly?: boolean;
  onChange: (next: WorkflowVersionTree) => void;
}) {
  const index = ordered.findIndex(s => s.uuid === step.uuid);
  const implicitNext = index >= 0 ? ordered[index + 1] ?? null : null;
  const targets = new Set(tree.connections.filter(c => c.fromStepUuid === step.uuid).map(c => c.toStepUuid));
  const others = ordered.filter(s => s.uuid !== step.uuid);
  const phaseName = new Map(tree.phases.map(p => [p.uuid, p.name]));

  function toggle(targetUuid: string, allowed: boolean) {
    onChange({ ...tree, connections: toggleConnection(tree.connections, step.uuid, targetUuid, allowed) });
  }

  return (
    <fieldset>
      <legend className="mb-1 block text-tiny font-medium text-slate-700 dark:text-slate-300">Can move to</legend>
      {others.length === 0 ? (
        <Text variant="caption" tone="muted">Add another stage to allow moves.</Text>
      ) : (
        <ul className="grid gap-1 sm:grid-cols-2">
          {others.map(target => {
            const isNext = implicitNext?.uuid === target.uuid;
            const id = `can-move-${step.uuid}-${target.uuid}`;
            return (
              <li key={target.uuid}>
                <label htmlFor={id} className="flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Checkbox
                    id={id}
                    checked={isNext || targets.has(target.uuid)}
                    disabled={readOnly || isNext}
                    onChange={(e) => toggle(target.uuid, e.target.checked)}
                  />
                  <span className="min-w-0 truncate text-slate-800 dark:text-slate-200">{target.name}</span>
                  <span className="shrink-0 text-2xs text-slate-400 dark:text-slate-500">
                    {isNext ? 'next in order' : phaseName.get(target.phaseUuid)}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <p className={clsx('mt-1.5 text-2xs', workflow.enforceConnections ? 'text-slate-500 dark:text-slate-400' : 'text-amber-700 dark:text-amber-300')}>
        {workflow.enforceConnections
          ? 'Enforced: tasks in this stage can only move to the checked stages.'
          : 'Not enforced: “Enforce connections” is off, so tasks can move to any stage. These choices apply once you turn it on.'}
      </p>
    </fieldset>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-2xs font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">{title}</h2>
      {hint && <p className="mb-2 mt-0.5 text-tiny text-slate-500 dark:text-slate-400">{hint}</p>}
      <div className={hint ? '' : 'mt-2'}>{children}</div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0 text-sm">
      <span className="mb-1 block text-tiny font-medium text-slate-700 dark:text-slate-300">{label}</span>
      {children}
    </label>
  );
}

function IconButton({ children, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { 'data-focus'?: string }) {
  return (
    <button
      type="button"
      {...props}
      className={clsx(
        'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-500 transition-colors',
        'hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
        'dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white',
        className,
      )}
    >
      {children}
    </button>
  );
}

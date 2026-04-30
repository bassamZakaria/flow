import { useMemo, useState } from 'react';
import clsx from 'clsx';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  WorkflowStepBehavior,
  WorkflowTransitionKind,
  type WorkflowVersionTree,
  type WorkflowPhase,
  type WorkflowStep,
  type WorkflowTransition,
  type ValidationReport,
} from '@/core/types/workflow';
import { Button } from '@/ui/primitives/button';
import { Input, Select } from '@/ui/primitives/input';
import { Icon, type IconProps } from '@/ui/atoms/icon';
import { useConfirm } from '@/ui/composites/shared/confirm-dialog';
import { reorderStep } from '@/core/utils/workflow-reorder';

const PHASE_SWATCHES = [
  '#A855F7', '#3B82F6', '#06B6D4', '#10B981',
  '#F59E0B', '#EF4444', '#EC4899', '#6366F1', '#64748B',
];

const BEHAVIOR_OPTIONS: Array<{ value: WorkflowStepBehavior; label: string; iconName: IconProps['name']; tone: string }> = [
  { value: WorkflowStepBehavior.Plain, label: 'Step', iconName: 'Circle', tone: 'text-slate-600 dark:text-slate-300' },
  { value: WorkflowStepBehavior.Gate, label: 'Gate', iconName: 'Clock', tone: 'text-slate-500 dark:text-slate-400' },
  { value: WorkflowStepBehavior.Terminal, label: 'Final', iconName: 'CheckCircle2', tone: 'text-emerald-600 dark:text-emerald-300' },
];

const KIND_OPTIONS: Array<{ value: WorkflowTransitionKind; label: string }> = [
  { value: WorkflowTransitionKind.Forward, label: 'Forward' },
  { value: WorkflowTransitionKind.Backward, label: 'Backward' },
  { value: WorkflowTransitionKind.Bounce, label: 'Bounce' },
];

interface Props {
  tree: WorkflowVersionTree;
  validation?: ValidationReport;
  readOnly?: boolean;
  onChange: (next: WorkflowVersionTree) => void;
  selectedStepUuid: string | null;
  onSelectStep: (uuid: string | null) => void;
}

export function WorkflowEditorPanel({ tree, validation, readOnly, onChange, selectedStepUuid, onSelectStep }: Props) {
  const orderedPhases = useMemo(
    () => [...tree.phases].sort((a, b) => a.position - b.position),
    [tree.phases],
  );
  const stepsByPhase = useMemo(() => {
    const map = new Map<string, WorkflowStep[]>();
    for (const phase of orderedPhases) map.set(phase.uuid, []);
    for (const step of [...tree.steps].sort((a, b) => a.position - b.position)) {
      const arr = map.get(step.phaseUuid);
      if (arr) arr.push(step);
    }
    return map;
  }, [orderedPhases, tree.steps]);

  return (
    <aside className="flex h-full w-[480px] shrink-0 flex-col border-r border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
      <div className="flex-1 space-y-6 overflow-auto p-5">
        <PhasesSection tree={tree} orderedPhases={orderedPhases} onChange={onChange} readOnly={readOnly} />
        <StepsSection
          tree={tree}
          orderedPhases={orderedPhases}
          stepsByPhase={stepsByPhase}
          validation={validation}
          readOnly={readOnly}
          onChange={onChange}
          selectedStepUuid={selectedStepUuid}
          onSelectStep={onSelectStep}
        />
      </div>
    </aside>
  );
}

// ---------- Phases ----------

function PhasesSection({
  tree, orderedPhases, onChange, readOnly,
}: {
  tree: WorkflowVersionTree;
  orderedPhases: WorkflowPhase[];
  onChange: (next: WorkflowVersionTree) => void;
  readOnly?: boolean;
}) {
  const [editingUuid, setEditingUuid] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftColor, setDraftColor] = useState(PHASE_SWATCHES[0]);
  const confirm = useConfirm();

  function startCreate() {
    setEditingUuid('__new__');
    setDraftName('');
    setDraftColor(PHASE_SWATCHES[orderedPhases.length % PHASE_SWATCHES.length]);
  }

  function startEdit(p: WorkflowPhase) {
    setEditingUuid(p.uuid);
    setDraftName(p.name);
    setDraftColor(p.color);
  }

  function cancelEdit() { setEditingUuid(null); }

  function commit() {
    const name = draftName.trim();
    if (!name) return;
    if (editingUuid === '__new__') {
      onChange({
        ...tree,
        phases: [...tree.phases, { uuid: crypto.randomUUID(), name, color: draftColor, position: orderedPhases.length }],
      });
    } else if (editingUuid) {
      onChange({
        ...tree,
        phases: tree.phases.map(p => p.uuid === editingUuid ? { ...p, name, color: draftColor } : p),
      });
    }
    cancelEdit();
  }

  function reorderTo(fromIdx: number, toIdx: number) {
    if (fromIdx === toIdx) return;
    const next = arrayMove(orderedPhases, fromIdx, toIdx);
    const positionByUuid = new Map(next.map((p, i) => [p.uuid, i]));
    onChange({
      ...tree,
      phases: tree.phases.map(p => positionByUuid.has(p.uuid) ? { ...p, position: positionByUuid.get(p.uuid)! } : p),
    });
  }

  async function deletePhase(p: WorkflowPhase) {
    const stepsInPhase = tree.steps.filter(s => s.phaseUuid === p.uuid);
    if (stepsInPhase.length > 0) {
      const ok = await confirm({
        title: `Delete "${p.name}"?`,
        message: `This will also remove its ${stepsInPhase.length} step(s) and any related connections.`,
        confirmLabel: 'Delete',
        danger: true,
      });
      if (!ok) return;
      const removedStepUuids = new Set(stepsInPhase.map(s => s.uuid));
      onChange({
        ...tree,
        phases: tree.phases.filter(x => x.uuid !== p.uuid),
        steps: tree.steps.filter(s => !removedStepUuids.has(s.uuid)),
        transitions: tree.transitions.filter(t => !removedStepUuids.has(t.fromStepUuid) && !removedStepUuids.has(t.toStepUuid)),
        dependencies: tree.dependencies.filter(d => !removedStepUuids.has(d.blockerStepUuid) && !removedStepUuids.has(d.blockedStepUuid)),
      });
    } else {
      onChange({ ...tree, phases: tree.phases.filter(x => x.uuid !== p.uuid) });
    }
    if (editingUuid === p.uuid) cancelEdit();
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const fromIdx = orderedPhases.findIndex(p => p.uuid === active.id);
    const toIdx = orderedPhases.findIndex(p => p.uuid === over.id);
    reorderTo(fromIdx, toIdx);
  }

  return (
    <Section title="Phases" hint="The workflow's high-level columns. Steps live inside phases.">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={orderedPhases.map(p => p.uuid)} strategy={verticalListSortingStrategy}>
          <ul className="space-y-1.5">
            {orderedPhases.map(phase => {
              const stepCount = tree.steps.filter(s => s.phaseUuid === phase.uuid).length;
              const isEditing = editingUuid === phase.uuid;
              return (
                <SortablePhaseRow key={phase.uuid} id={phase.uuid} disabled={isEditing || readOnly}>
                  {(handleProps, isDragging) => (
                    isEditing ? (
                      <PhaseEditor
                        name={draftName} color={draftColor}
                        onName={setDraftName} onColor={setDraftColor}
                        onCancel={cancelEdit} onSave={commit}
                      />
                    ) : (
                      <div className={clsx('flex items-center gap-2 rounded-lg border bg-white px-2 py-2 transition-opacity dark:bg-slate-900', isDragging && 'opacity-60', 'border-slate-200 dark:border-slate-700')}>
                        {!readOnly && (
                          <button
                            type="button"
                            aria-label="Drag to reorder"
                            title="Drag to reorder"
                            className="inline-flex h-6 w-5 shrink-0 cursor-grab items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing dark:hover:bg-slate-800 dark:hover:text-white"
                            {...handleProps}
                          >
                            <Icon name="GripVertical" size="xs" />
                          </button>
                        )}
                        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: phase.color }} aria-hidden />
                        <span className="flex-1 truncate text-sm font-medium text-slate-900 dark:text-white">{phase.name}</span>
                        <span className="shrink-0 text-[10px] text-slate-400 dark:text-slate-500">
                          {stepCount} step{stepCount === 1 ? '' : 's'}
                        </span>
                        {!readOnly && (
                          <div className="flex items-center gap-0.5">
                            <IconButton onClick={() => startEdit(phase)} title="Edit"><Icon name="Pencil" size="xs" /></IconButton>
                            <IconButton onClick={() => deletePhase(phase)} title="Delete" className="hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30">
                              <Icon name="Trash2" size="xs" />
                            </IconButton>
                          </div>
                        )}
                      </div>
                    )
                  )}
                </SortablePhaseRow>
              );
            })}
          </ul>
        </SortableContext>
      </DndContext>

      {!readOnly && (editingUuid === '__new__' ? (
        <div className="mt-1.5 rounded-lg border border-brand-200 bg-brand-50 dark:border-brand-700 dark:bg-brand-900/20">
          <PhaseEditor
            name={draftName} color={draftColor}
            onName={setDraftName} onColor={setDraftColor}
            onCancel={cancelEdit} onSave={commit} isNew
          />
        </div>
      ) : (
        <Button variant="secondary" size="sm" onClick={startCreate} className="mt-1.5 w-full justify-center">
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
    <div className="flex flex-col gap-2 px-3 py-2.5">
      <div className="flex items-center gap-2">
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
        <Input
          value={name} onChange={(e) => onName(e.target.value)}
          placeholder={isNew ? 'New phase name' : 'Phase name'}
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); onSave(); }
            if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
          }}
          className="text-sm"
        />
      </div>
      <div className="flex flex-wrap gap-1">
        {PHASE_SWATCHES.map((swatch) => (
          <button
            key={swatch} type="button" onClick={() => onColor(swatch)}
            aria-label={`Pick color ${swatch}`}
            className={clsx('h-5 w-5 rounded-full transition-transform', color === swatch && 'ring-2 ring-offset-1 ring-offset-white ring-slate-900 scale-110 dark:ring-offset-slate-900 dark:ring-white')}
            style={{ background: swatch }}
          />
        ))}
      </div>
      <div className="flex justify-end gap-2 pt-0.5">
        <Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
        <Button size="sm" onClick={onSave} disabled={!name.trim()}>{isNew ? 'Add' : 'Save'}</Button>
      </div>
    </div>
  );
}

function SortablePhaseRow({
  id, disabled, children,
}: {
  id: string;
  disabled?: boolean;
  children: (handleProps: React.HTMLAttributes<HTMLButtonElement>, isDragging: boolean) => React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  const style: React.CSSProperties = { transform: CSS.Transform.toString(transform), transition };
  return (
    <li ref={setNodeRef} style={style}>
      {children({ ...attributes, ...listeners } as React.HTMLAttributes<HTMLButtonElement>, isDragging)}
    </li>
  );
}

// ---------- Steps ----------

function StepsSection({
  tree, orderedPhases, stepsByPhase, validation, readOnly, onChange, selectedStepUuid, onSelectStep,
}: {
  tree: WorkflowVersionTree;
  orderedPhases: WorkflowPhase[];
  stepsByPhase: Map<string, WorkflowStep[]>;
  validation?: ValidationReport;
  readOnly?: boolean;
  onChange: (next: WorkflowVersionTree) => void;
  selectedStepUuid: string | null;
  onSelectStep: (uuid: string | null) => void;
}) {
  function addStep(phaseUuid: string) {
    const newStep: WorkflowStep = {
      uuid: crypto.randomUUID(),
      phaseUuid,
      name: 'New step',
      behaviorKind: WorkflowStepBehavior.Plain,
      position: tree.steps.length,
      config: {},
    };
    onChange({ ...tree, steps: [...tree.steps, newStep] });
    onSelectStep(newStep.uuid);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [activeStepUuid, setActiveStepUuid] = useState<string | null>(null);
  const activeStep = activeStepUuid ? tree.steps.find((s) => s.uuid === activeStepUuid) ?? null : null;

  function handleDragStart(event: DragStartEvent) {
    setActiveStepUuid(String(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveStepUuid(null);
    const { active, over } = event;
    if (!over) return;
    const movedUuid = String(active.id);
    const overId = String(over.id);

    const overStep = tree.steps.find((s) => s.uuid === overId);
    let targetPhaseUuid: string;
    let targetIndexInPhase: number;
    if (overStep) {
      // Dropped on another step row.
      targetPhaseUuid = overStep.phaseUuid;
      const phaseStepsExclMoved = (stepsByPhase.get(targetPhaseUuid) ?? []).filter(
        (s) => s.uuid !== movedUuid,
      );
      targetIndexInPhase = phaseStepsExclMoved.findIndex((s) => s.uuid === overStep.uuid);
      if (targetIndexInPhase < 0) targetIndexInPhase = phaseStepsExclMoved.length;
    } else if (overId.startsWith('phase-drop:')) {
      // Dropped on an empty phase container.
      targetPhaseUuid = overId.slice('phase-drop:'.length);
      const list = stepsByPhase.get(targetPhaseUuid) ?? [];
      targetIndexInPhase = list.filter((s) => s.uuid !== movedUuid).length;
    } else {
      return;
    }

    const result = reorderStep(
      { phases: tree.phases, steps: tree.steps, transitions: tree.transitions },
      movedUuid,
      targetPhaseUuid,
      targetIndexInPhase,
    );
    if (result.steps === tree.steps && result.transitions === tree.transitions) return;
    onChange({ ...tree, steps: result.steps, transitions: result.transitions });
  }

  return (
    <Section title="Steps" hint="Each step is one stage in the lifecycle, grouped by phase. Drag to reorder.">
      {orderedPhases.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-300 px-3 py-4 text-center text-[11px] italic text-slate-500 dark:border-slate-700 dark:text-slate-400">
          Create at least one phase first.
        </p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="space-y-3">
            {orderedPhases.map((phase) => {
              const phaseSteps = stepsByPhase.get(phase.uuid) ?? [];
              return (
                <PhaseStepGroup
                  key={phase.uuid}
                  phase={phase}
                  phaseSteps={phaseSteps}
                  readOnly={readOnly}
                  onAdd={() => addStep(phase.uuid)}
                >
                  {phaseSteps.map((step) => (
                    <SortableStepRow key={step.uuid} id={step.uuid} disabled={readOnly}>
                      {(handleProps, isDragging) => (
                        <StepCard
                          tree={tree} step={step} phase={phase}
                          validation={validation} readOnly={readOnly}
                          expanded={selectedStepUuid === step.uuid}
                          onToggle={() => onSelectStep(selectedStepUuid === step.uuid ? null : step.uuid)}
                          onChange={onChange}
                          onDeselect={() => onSelectStep(null)}
                          dragHandleProps={handleProps}
                          isDragging={isDragging}
                        />
                      )}
                    </SortableStepRow>
                  ))}
                </PhaseStepGroup>
              );
            })}
          </div>
          <DragOverlay>
            {activeStep ? (
              <div className="rounded-lg border border-brand-300 bg-white px-3 py-2 text-[13px] font-semibold shadow-md dark:border-brand-700 dark:bg-slate-900 dark:text-white">
                {activeStep.name}
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}
    </Section>
  );
}

function PhaseStepGroup({
  phase, phaseSteps, readOnly, onAdd, children,
}: {
  phase: WorkflowPhase;
  phaseSteps: WorkflowStep[];
  readOnly?: boolean;
  onAdd: () => void;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `phase-drop:${phase.uuid}` });
  return (
    <div>
      <div className="flex items-center gap-2 px-1 pb-1.5">
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: phase.color }} aria-hidden />
        <span className="text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: phase.color }}>
          {phase.name}
        </span>
        <span className="text-[10px] text-slate-400">{phaseSteps.length}</span>
        {!readOnly && (
          <button
            type="button"
            onClick={onAdd}
            className="ml-auto inline-flex h-5 items-center gap-1 rounded px-1.5 text-[10px] font-medium text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <Icon name="Plus" size="xs" /> Step
          </button>
        )}
      </div>
      <SortableContext items={phaseSteps.map((s) => s.uuid)} strategy={verticalListSortingStrategy}>
        <ul
          ref={setNodeRef}
          className={clsx(
            'space-y-1.5 rounded-md',
            isOver && phaseSteps.length === 0 && 'bg-brand-50/50 dark:bg-brand-900/10',
          )}
        >
          {children}
          {phaseSteps.length === 0 && (
            <li className={clsx(
              'rounded-md border border-dashed px-3 py-2 text-center text-[11px] italic',
              isOver
                ? 'border-brand-300 text-brand-700 dark:border-brand-700 dark:text-brand-300'
                : 'border-slate-200 text-slate-400 dark:border-slate-700',
            )}>
              {isOver ? 'Drop step here' : 'No steps in this phase.'}
            </li>
          )}
        </ul>
      </SortableContext>
    </div>
  );
}

function SortableStepRow({
  id, disabled, children,
}: {
  id: string;
  disabled?: boolean;
  children: (handleProps: React.HTMLAttributes<HTMLButtonElement>, isDragging: boolean) => React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };
  return (
    <li ref={setNodeRef} style={style}>
      {children({ ...attributes, ...listeners } as React.HTMLAttributes<HTMLButtonElement>, isDragging)}
    </li>
  );
}

function StepCard({
  tree, step, phase, validation, readOnly, expanded, onToggle, onChange, onDeselect,
  dragHandleProps, isDragging,
}: {
  tree: WorkflowVersionTree;
  step: WorkflowStep;
  phase: WorkflowPhase;
  validation?: ValidationReport;
  readOnly?: boolean;
  expanded: boolean;
  onToggle: () => void;
  onChange: (next: WorkflowVersionTree) => void;
  onDeselect: () => void;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
  isDragging?: boolean;
}) {
  const errors = (validation?.errors ?? []).filter(e => e.stepUuid === step.uuid);
  const hasError = errors.length > 0;
  const confirm = useConfirm();

  function patch<K extends keyof WorkflowStep>(key: K, value: WorkflowStep[K]) {
    onChange({
      ...tree,
      steps: tree.steps.map(s => s.uuid === step.uuid ? { ...s, [key]: value } : s),
    });
  }

  async function deleteStep() {
    const ok = await confirm({
      title: `Delete step "${step.name}"?`,
      message: 'This also removes any transitions and dependencies that reference it.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    onChange({
      ...tree,
      steps: tree.steps.filter(s => s.uuid !== step.uuid),
      transitions: tree.transitions.filter(t => t.fromStepUuid !== step.uuid && t.toStepUuid !== step.uuid),
      dependencies: tree.dependencies.filter(d => d.blockerStepUuid !== step.uuid && d.blockedStepUuid !== step.uuid),
    });
    onDeselect();
  }

  const beh = BEHAVIOR_OPTIONS.find(b => b.value === step.behaviorKind);
  const otherSteps = tree.steps.filter(s => s.uuid !== step.uuid);
  const outgoing = tree.transitions.filter(t => t.fromStepUuid === step.uuid);

  return (
    <div className={clsx(
      'overflow-hidden rounded-lg border transition-shadow',
      expanded ? 'border-brand-300 bg-white shadow-sm dark:border-brand-700 dark:bg-slate-900' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900',
      hasError && 'ring-1 ring-red-300 dark:ring-red-800',
      isDragging && 'shadow-lg',
    )}>
      <div className="flex items-center gap-1 px-1.5 py-2 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800">
        {!readOnly && dragHandleProps && (
          <button
            type="button"
            aria-label="Drag to reorder step"
            title="Drag to reorder"
            className="inline-flex h-6 w-5 shrink-0 cursor-grab items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing dark:hover:bg-slate-800 dark:hover:text-white"
            {...dragHandleProps}
          >
            <Icon name="GripVertical" size="xs" />
          </button>
        )}
        <button
          type="button"
          onClick={onToggle}
          className="flex flex-1 items-center gap-2 text-left"
        >
        <Icon
          name={expanded ? 'ChevronDown' : 'ChevronRight'}
          size="xs"
          className="shrink-0 text-slate-400"
        />
        <span className="truncate text-[13px] font-semibold text-slate-900 dark:text-white">{step.name}</span>
        {beh && (
          <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
            <Icon name={beh.iconName} size="xs" className={beh.tone} />
            {beh.label}
          </span>
        )}
        {hasError && (
          <span className="ml-1 inline-flex items-center text-red-600 dark:text-red-400">
            <Icon name="AlertCircle" size="xs" />
          </span>
        )}
        </button>
      </div>

      {expanded && (
        <div className="space-y-4 border-t border-slate-200 px-3 py-3 dark:border-slate-700">
          {hasError && (
            <ul className="rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] text-red-700 dark:border-red-900/40 dark:bg-red-900/20 dark:text-red-300">
              {errors.map((err, i) => <li key={i}>· {err.message}</li>)}
            </ul>
          )}
          <Field label="Name">
            <Input
              value={step.name} onChange={(e) => patch('name', e.target.value)}
              disabled={readOnly} aria-label="Step name" className="text-sm"
            />
          </Field>
          <Field label="Phase">
            <Select
              value={step.phaseUuid} onChange={(e) => patch('phaseUuid', e.target.value)}
              disabled={readOnly} aria-label="Step phase" className="w-full"
            >
              {[...tree.phases].sort((a, b) => a.position - b.position).map(p => (
                <option key={p.uuid} value={p.uuid}>{p.name}</option>
              ))}
            </Select>
          </Field>

          <Field label="Behavior" hint="What this step does in the lifecycle">
            <div className="grid grid-cols-3 gap-1.5">
              {BEHAVIOR_OPTIONS.map(opt => {
                const sel = step.behaviorKind === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => patch('behaviorKind', opt.value)}
                    disabled={readOnly}
                    className={clsx(
                      'flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-semibold transition-colors',
                      sel
                        ? 'border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-700 dark:bg-brand-900/30 dark:text-brand-300'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800',
                      readOnly && 'cursor-not-allowed opacity-60',
                    )}
                  >
                    <Icon name={opt.iconName} size="xs" className={sel ? '' : opt.tone} />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </Field>

          <ConnectionsField
            tree={tree} step={step} otherSteps={otherSteps} outgoing={outgoing}
            readOnly={readOnly} onChange={onChange}
          />

          <DependenciesField
            tree={tree} step={step} otherSteps={otherSteps}
            readOnly={readOnly} onChange={onChange}
          />

          {!readOnly && (
            <div className="flex justify-end pt-1">
              <Button
                variant="ghost" size="sm" onClick={deleteStep}
                className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20"
              >
                <Icon name="Trash2" size="xs" /> Delete step
              </Button>
            </div>
          )}

          {!phase && null /* phase always exists; placeholder to avoid unused-var lint */}
        </div>
      )}
    </div>
  );
}

function ConnectionsField({
  tree, step, otherSteps, outgoing, readOnly, onChange,
}: {
  tree: WorkflowVersionTree;
  step: WorkflowStep;
  otherSteps: WorkflowStep[];
  outgoing: WorkflowTransition[];
  readOnly?: boolean;
  onChange: (next: WorkflowVersionTree) => void;
}) {
  function patchTransition(uuid: string, patch: Partial<WorkflowTransition>) {
    onChange({
      ...tree,
      transitions: tree.transitions.map(t => t.uuid === uuid ? { ...t, ...patch } : t),
    });
  }
  function removeTransition(uuid: string) {
    onChange({ ...tree, transitions: tree.transitions.filter(t => t.uuid !== uuid) });
  }
  function addTransition() {
    if (otherSteps.length === 0) return;
    const newT: WorkflowTransition = {
      uuid: crypto.randomUUID(),
      fromStepUuid: step.uuid,
      toStepUuid: otherSteps[0].uuid,
      kind: WorkflowTransitionKind.Forward,
      label: null,
    };
    onChange({ ...tree, transitions: [...tree.transitions, newT] });
  }

  // Group otherSteps by phase for the target dropdown
  const orderedPhases = [...tree.phases].sort((a, b) => a.position - b.position);

  return (
    <Field label="Outgoing connections" hint="Where the task can go from this step.">
      {outgoing.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-200 px-3 py-2 text-center text-[11px] italic text-slate-400 dark:border-slate-700">
          No connections yet.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {outgoing.map(t => {
            const target = otherSteps.find(s => s.uuid === t.toStepUuid);
            const targetPhase = target ? tree.phases.find(p => p.uuid === target.phaseUuid) : null;
            return (
              <li key={t.uuid} className="space-y-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-2 dark:border-slate-700 dark:bg-slate-800/50">
                <div className="flex items-center gap-1.5">
                  {targetPhase && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: targetPhase.color }} aria-hidden />
                  )}
                  <Select
                    value={t.toStepUuid}
                    onChange={(e) => patchTransition(t.uuid, { toStepUuid: e.target.value })}
                    disabled={readOnly}
                    aria-label="Target step"
                    className="min-w-0 flex-1 text-xs"
                  >
                    {orderedPhases.map(p => {
                      const phaseSteps = otherSteps.filter(s => s.phaseUuid === p.uuid);
                      if (phaseSteps.length === 0) return null;
                      return (
                        <optgroup key={p.uuid} label={p.name}>
                          {phaseSteps.map(s => <option key={s.uuid} value={s.uuid}>{s.name}</option>)}
                        </optgroup>
                      );
                    })}
                  </Select>
                  {!readOnly && (
                    <IconButton onClick={() => removeTransition(t.uuid)} title="Remove" className="hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30">
                      <Icon name="Trash2" size="xs" />
                    </IconButton>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {KIND_OPTIONS.map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => patchTransition(t.uuid, { kind: opt.value })}
                      disabled={readOnly}
                      className={clsx(
                        'flex-1 rounded px-1 py-0.5 text-[10px] font-semibold transition-colors',
                        t.kind === opt.value
                          ? 'bg-brand-600 text-white dark:bg-brand-500'
                          : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-700',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <Input
                  value={t.label ?? ''}
                  onChange={(e) => patchTransition(t.uuid, { label: e.target.value || null })}
                  placeholder="Label (optional)"
                  disabled={readOnly}
                  aria-label="Connection label"
                  className="text-xs"
                />
              </li>
            );
          })}
        </ul>
      )}
      {!readOnly && otherSteps.length > 0 && (
        <Button variant="secondary" size="sm" onClick={addTransition} className="mt-1.5 w-full justify-center">
          <Icon name="Plus" size="xs" /> Add connection
        </Button>
      )}
    </Field>
  );
}

function DependenciesField({
  tree, step, otherSteps, readOnly, onChange,
}: {
  tree: WorkflowVersionTree;
  step: WorkflowStep;
  otherSteps: WorkflowStep[];
  readOnly?: boolean;
  onChange: (next: WorkflowVersionTree) => void;
}) {
  const dependencies = tree.dependencies.filter(d => d.blockedStepUuid === step.uuid);
  const [query, setQuery] = useState('');
  const filtered = otherSteps.filter(s => !query ? true : s.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <Field label="Dependencies" hint="These steps must finish before this one can become Active.">
      {otherSteps.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-200 px-3 py-2 text-center text-[11px] italic text-slate-400 dark:border-slate-700">
          No other steps to depend on.
        </p>
      ) : (
        <>
          {otherSteps.length > 6 && (
            <div className="relative mb-1.5">
              <Icon name="Search" size="xs" className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={query} onChange={(e) => setQuery(e.target.value)}
                placeholder="Search steps…" aria-label="Search dependency candidates"
                className="pl-7 text-xs" disabled={readOnly}
              />
            </div>
          )}
          <ul className="max-h-[180px] space-y-0.5 overflow-auto rounded-md border border-slate-200 p-1 dark:border-slate-700">
            {filtered.length === 0 ? (
              <li className="px-2 py-1.5 text-[11px] italic text-slate-500 dark:text-slate-400">No matching steps.</li>
            ) : filtered.map(s => {
              const checked = dependencies.some(d => d.blockerStepUuid === s.uuid);
              const sPhase = tree.phases.find(p => p.uuid === s.phaseUuid);
              return (
                <li key={s.uuid}>
                  <label className={clsx(
                    'flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs transition-colors',
                    checked ? 'bg-brand-50 dark:bg-brand-900/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800',
                    readOnly && 'cursor-not-allowed opacity-60',
                  )}>
                    <input
                      type="checkbox" checked={checked} disabled={readOnly}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...tree.dependencies, { uuid: crypto.randomUUID(), blockerStepUuid: s.uuid, blockedStepUuid: step.uuid }]
                          : tree.dependencies.filter(d => !(d.blockerStepUuid === s.uuid && d.blockedStepUuid === step.uuid));
                        onChange({ ...tree, dependencies: next });
                      }}
                      className="h-3.5 w-3.5"
                    />
                    {sPhase && <span className="h-1.5 w-1.5 rounded-full" style={{ background: sPhase.color }} aria-hidden />}
                    <span className="truncate">{s.name}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Field>
  );
}

// ---------- shared bits ----------

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">{title}</h2>
      {hint && <p className="mb-2 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>}
      <div className={hint ? '' : 'mt-2'}>{children}</div>
    </section>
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

function IconButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={clsx(
        'inline-flex h-6 w-6 items-center justify-center rounded text-slate-500 transition-colors',
        'hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30',
        'dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white',
        props.className,
      )}
    >
      {children}
    </button>
  );
}

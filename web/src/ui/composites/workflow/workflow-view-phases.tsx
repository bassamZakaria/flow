import { DndContext, type DragEndEvent, useSensor, useSensors, PointerSensor } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { WorkflowVersionTree, WorkflowStep } from '@/core/types/workflow';
import { WorkflowStepBehavior } from '@/core/types/workflow';
import { Button } from '@/ui/primitives/button';
import { Icon } from '@/ui/atoms/icon';

interface Props { tree: WorkflowVersionTree; onChange: (next: WorkflowVersionTree) => void; onSelectStep: (uuid: string) => void; readOnly?: boolean; }

export function WorkflowViewPhases({ tree, onChange, onSelectStep, readOnly = false }: Props) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  function handleDragEnd(e: DragEndEvent) {
    if (readOnly || !e.over) return;
    const activeStep = tree.steps.find(s => s.uuid === e.active.id);
    if (!activeStep) return;
    const overId = e.over.id as string;
    const overStep = tree.steps.find(s => s.uuid === overId);
    const overPhase = tree.phases.find(p => p.uuid === overId);
    if (overStep) {
      const newPhaseUuid = overStep.phaseUuid;
      const filtered = tree.steps.filter(s => s.uuid !== activeStep.uuid);
      const overIdx = filtered.findIndex(s => s.uuid === overStep.uuid);
      const next = [...filtered.slice(0, overIdx), { ...activeStep, phaseUuid: newPhaseUuid }, ...filtered.slice(overIdx)];
      onChange({ ...tree, steps: reposition(next) });
    } else if (overPhase) {
      const filtered = tree.steps.filter(s => s.uuid !== activeStep.uuid);
      const next = [...filtered, { ...activeStep, phaseUuid: overPhase.uuid }];
      onChange({ ...tree, steps: reposition(next) });
    }
  }

  function addStep(phaseUuid: string) {
    if (readOnly) return;
    const newStep: WorkflowStep = {
      uuid: crypto.randomUUID(), phaseUuid, name: 'New step',
      behaviorKind: WorkflowStepBehavior.Plain, position: tree.steps.length,
      config: {}, defaultEstimatedMinutes: null, defaultAssigneeRole: null,
    };
    onChange({ ...tree, steps: reposition([...tree.steps, newStep]) });
  }

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="flex gap-3 overflow-x-auto p-6">
        {tree.phases.map(phase => {
          const phaseSteps = tree.steps.filter(s => s.phaseUuid === phase.uuid);
          return (
            <div key={phase.uuid} id={phase.uuid} className="flex w-72 shrink-0 flex-col rounded-lg border border-dashed p-3"
              style={{ borderColor: phase.color, background: `${phase.color}08` }}>
              <div className="mb-2 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ background: phase.color }} aria-hidden />
                <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: phase.color }}>{phase.name}</span>
                {!readOnly && (
                  <Button variant="ghost" size="sm" className="ml-auto" onClick={() => addStep(phase.uuid)} aria-label={`Add step to ${phase.name}`}><Icon name="Plus" size="xs" /></Button>
                )}
              </div>
              <SortableContext items={phaseSteps.map(s => s.uuid)} strategy={verticalListSortingStrategy}>
                <ul role="list" className="space-y-2">
                  {phaseSteps.map(step => <SortableStepCard key={step.uuid} step={step} onSelect={() => onSelectStep(step.uuid)} readOnly={readOnly} />)}
                </ul>
              </SortableContext>
            </div>
          );
        })}
      </div>
    </DndContext>
  );
}

function reposition(steps: WorkflowStep[]): WorkflowStep[] {
  return steps.map((s, i) => ({ ...s, position: i }));
}

function SortableStepCard({ step, onSelect, readOnly = false }: { step: WorkflowStep; onSelect: () => void; readOnly?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: step.uuid, disabled: readOnly });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };
  return (
    <li ref={setNodeRef} style={style} {...attributes} {...(readOnly ? {} : listeners)}>
      <button
        type="button" onClick={readOnly ? undefined : onSelect}
        className="block w-full rounded-md border border-slate-200 bg-white p-2 text-left text-xs hover:border-brand-300 dark:border-slate-700 dark:bg-slate-800"
      >
        <div className="truncate font-medium text-slate-900 dark:text-white">{step.name}</div>
        <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">{step.behaviorKind.toLowerCase().replace(/_/g, ' ')}</div>
      </button>
    </li>
  );
}

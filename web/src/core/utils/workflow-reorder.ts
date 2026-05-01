import type {
  WorkflowPhase,
  WorkflowStep,
  WorkflowConnection,
} from '@/core/types/workflow';

export interface ReorderInput {
  phases: WorkflowPhase[];
  steps: WorkflowStep[];
  connections: WorkflowConnection[];
}

export interface ReorderResult {
  steps: WorkflowStep[];
  connections: WorkflowConnection[];
}

/**
 * Reorders a step within or across phases. Recomputes step `position` to match the
 * new linear order (phases in position order, steps within each phase in their
 * new local order). Connections whose both endpoints still exist are preserved.
 *
 * - `movedStepUuid`: the step being dragged
 * - `targetPhaseUuid`: phase the step ends up in (may equal current phase)
 * - `targetIndexInPhase`: 0-based index inside the target phase's step list AFTER
 *    the move; if the moved step is being inserted "at the end" pass the new length
 *    of the destination list (i.e. count of steps in target phase post-move minus
 *    one is also acceptable — both produce the same final order).
 */
export function reorderStep(
  input: ReorderInput,
  movedStepUuid: string,
  targetPhaseUuid: string,
  targetIndexInPhase: number,
): ReorderResult {
  const moved = input.steps.find((s) => s.uuid === movedStepUuid);
  if (!moved) return { steps: input.steps, connections: input.connections };

  const orderedPhases = [...input.phases].sort((a, b) => a.position - b.position);

  const stepsByPhase = new Map<string, WorkflowStep[]>();
  for (const phase of orderedPhases) stepsByPhase.set(phase.uuid, []);
  const sortedSteps = [...input.steps].sort((a, b) => a.position - b.position);
  for (const step of sortedSteps) {
    if (step.uuid === movedStepUuid) continue;
    const arr = stepsByPhase.get(step.phaseUuid);
    if (arr) arr.push(step);
  }

  const targetList = stepsByPhase.get(targetPhaseUuid);
  if (!targetList) return { steps: input.steps, connections: input.connections };
  const insertAt = clamp(targetIndexInPhase, 0, targetList.length);
  const movedWithPhase: WorkflowStep = { ...moved, phaseUuid: targetPhaseUuid };
  targetList.splice(insertAt, 0, movedWithPhase);

  const linear: WorkflowStep[] = [];
  for (const phase of orderedPhases) {
    const arr = stepsByPhase.get(phase.uuid);
    if (arr) linear.push(...arr);
  }

  const newSteps: WorkflowStep[] = linear.map((s, idx) => ({ ...s, position: idx }));
  const surviving = new Set(newSteps.map((s) => s.uuid));

  const connections = input.connections.filter(
    (c) => surviving.has(c.fromStepUuid) && surviving.has(c.toStepUuid),
  );

  return { steps: newSteps, connections };
}

function clamp(n: number, lo: number, hi: number): number {
  if (n < lo) return lo;
  if (n > hi) return hi;
  return n;
}

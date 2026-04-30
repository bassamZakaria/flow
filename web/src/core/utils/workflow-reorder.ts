import type {
  WorkflowPhase,
  WorkflowStep,
  WorkflowTransition,
} from '@/core/types/workflow';
import { WorkflowTransitionKind } from '@/core/types/workflow';

export interface ReorderInput {
  phases: WorkflowPhase[];
  steps: WorkflowStep[];
  transitions: WorkflowTransition[];
}

export interface ReorderResult {
  steps: WorkflowStep[];
  transitions: WorkflowTransition[];
}

/**
 * Reorders a step within or across phases. Recomputes step `position` to match the
 * new linear order (phases in position order, steps within each phase in their
 * new local order). Auto-rewires the Forward transition chain so consecutive
 * steps in the linear order are connected. Backward and Bounce transitions are
 * preserved if both their endpoints still exist.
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
  if (!moved) return { steps: input.steps, transitions: input.transitions };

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
  if (!targetList) return { steps: input.steps, transitions: input.transitions };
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

  const preserved = input.transitions.filter(
    (t) =>
      t.kind !== WorkflowTransitionKind.Forward &&
      surviving.has(t.fromStepUuid) &&
      surviving.has(t.toStepUuid),
  );

  const forward: WorkflowTransition[] = [];
  const oldForwardByPair = new Map<string, WorkflowTransition>();
  for (const t of input.transitions) {
    if (t.kind === WorkflowTransitionKind.Forward) {
      oldForwardByPair.set(`${t.fromStepUuid}::${t.toStepUuid}`, t);
    }
  }
  for (let i = 0; i < newSteps.length - 1; i++) {
    const from = newSteps[i];
    const to = newSteps[i + 1];
    const existing = oldForwardByPair.get(`${from.uuid}::${to.uuid}`);
    forward.push({
      uuid: existing?.uuid ?? '',
      fromStepUuid: from.uuid,
      toStepUuid: to.uuid,
      kind: WorkflowTransitionKind.Forward,
      label: existing?.label ?? null,
    });
  }

  return { steps: newSteps, transitions: [...forward, ...preserved] };
}

function clamp(n: number, lo: number, hi: number): number {
  if (n < lo) return lo;
  if (n > hi) return hi;
  return n;
}

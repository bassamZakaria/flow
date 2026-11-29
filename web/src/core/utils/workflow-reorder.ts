import type {
  WorkflowPhase,
  WorkflowStep,
  WorkflowConnection,
} from '@/core/types/workflow';
import { computeOrderedSteps } from './workflow-order';

export interface ReorderInput {
  phases: WorkflowPhase[];
  steps: WorkflowStep[];
  connections: WorkflowConnection[];
}

export interface ReorderResult {
  steps: WorkflowStep[];
  connections: WorkflowConnection[];
}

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

export enum MoveDirection {
  Up = 'up',
  Down = 'down',
}

export function moveStepBy(input: ReorderInput, stepUuid: string, direction: MoveDirection): ReorderResult {
  const unchanged = { steps: input.steps, connections: input.connections };
  const step = input.steps.find((s) => s.uuid === stepUuid);
  if (!step) return unchanged;
  const orderedPhases = [...input.phases].sort((a, b) => a.position - b.position);
  const phaseIdx = orderedPhases.findIndex((p) => p.uuid === step.phaseUuid);
  const stepsIn = (phaseUuid: string) =>
    input.steps.filter((s) => s.phaseUuid === phaseUuid).sort((a, b) => a.position - b.position);
  const idx = stepsIn(step.phaseUuid).findIndex((s) => s.uuid === stepUuid);
  const lastIdx = stepsIn(step.phaseUuid).length - 1;

  if (direction === MoveDirection.Up) {
    if (idx > 0) return reorderStep(input, stepUuid, step.phaseUuid, idx - 1);
    const prev = orderedPhases[phaseIdx - 1];
    return prev ? reorderStep(input, stepUuid, prev.uuid, stepsIn(prev.uuid).length) : unchanged;
  }
  if (idx < lastIdx) return reorderStep(input, stepUuid, step.phaseUuid, idx + 1);
  const next = orderedPhases[phaseIdx + 1];
  return next ? reorderStep(input, stepUuid, next.uuid, 0) : unchanged;
}

export function canMoveStep(input: ReorderInput, stepUuid: string, direction: MoveDirection): boolean {
  return moveStepBy(input, stepUuid, direction).steps !== input.steps;
}

function clamp(n: number, lo: number, hi: number): number {
  if (n < lo) return lo;
  if (n > hi) return hi;
  return n;
}

export function normalizePositions<T extends ReorderInput>(tree: T): T {
  const phases = [...tree.phases]
    .sort((a, b) => a.position - b.position)
    .map((p, i) => ({ ...p, position: i }));
  const steps = computeOrderedSteps({ phases, steps: tree.steps })
    .map((s, i) => ({ ...s, position: i }));
  return { ...tree, phases, steps };
}

export function toggleConnection(
  connections: WorkflowConnection[],
  fromStepUuid: string,
  toStepUuid: string,
  allowed: boolean,
): WorkflowConnection[] {
  const exists = connections.some(c => c.fromStepUuid === fromStepUuid && c.toStepUuid === toStepUuid);
  if (allowed) {
    return exists ? connections : [...connections, { uuid: crypto.randomUUID(), fromStepUuid, toStepUuid, label: null }];
  }
  return connections.filter(c => !(c.fromStepUuid === fromStepUuid && c.toStepUuid === toStepUuid));
}

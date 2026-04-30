import { describe, expect, it } from 'vitest';
import { reorderStep } from './workflow-reorder';
import {
  WorkflowStepBehavior,
  WorkflowTransitionKind,
  type WorkflowPhase,
  type WorkflowStep,
  type WorkflowTransition,
} from '@/core/types/workflow';

function p(uuid: string, name: string, position: number): WorkflowPhase {
  return { uuid, name, color: '#000', position };
}
function s(uuid: string, phaseUuid: string, name: string, position: number): WorkflowStep {
  return {
    uuid, phaseUuid, name,
    behaviorKind: WorkflowStepBehavior.Plain,
    position, config: {},
  };
}
function tx(uuid: string, from: string, to: string, kind: WorkflowTransitionKind): WorkflowTransition {
  return { uuid, fromStepUuid: from, toStepUuid: to, kind, label: null };
}

describe('reorderStep', () => {
  it('within-phase reorder rewires the forward chain', () => {
    const phases = [p('ph', 'Phase', 0)];
    const steps = [
      s('a', 'ph', 'A', 0),
      s('b', 'ph', 'B', 1),
      s('c', 'ph', 'C', 2),
      s('d', 'ph', 'D', 3),
    ];
    const transitions = [
      tx('t1', 'a', 'b', WorkflowTransitionKind.Forward),
      tx('t2', 'b', 'c', WorkflowTransitionKind.Forward),
      tx('t3', 'c', 'd', WorkflowTransitionKind.Forward),
    ];

    // Move C above B → [A, C, B, D]
    const out = reorderStep({ phases, steps, transitions }, 'c', 'ph', 1);

    expect(out.steps.map((x) => x.uuid)).toEqual(['a', 'c', 'b', 'd']);
    expect(out.steps.map((x) => x.position)).toEqual([0, 1, 2, 3]);
    expect(out.transitions.filter((t) => t.kind === WorkflowTransitionKind.Forward).map((t) => `${t.fromStepUuid}->${t.toStepUuid}`))
      .toEqual(['a->c', 'c->b', 'b->d']);
  });

  it('cross-phase move updates phaseUuid and rewires forward chain', () => {
    const phases = [p('p1', 'P1', 0), p('p2', 'P2', 1)];
    const steps = [
      s('a', 'p1', 'A', 0),
      s('b', 'p1', 'B', 1),
      s('c', 'p2', 'C', 2),
      s('d', 'p2', 'D', 3),
    ];
    const transitions = [
      tx('t1', 'a', 'b', WorkflowTransitionKind.Forward),
      tx('t2', 'b', 'c', WorkflowTransitionKind.Forward),
      tx('t3', 'c', 'd', WorkflowTransitionKind.Forward),
    ];

    // Move B from p1 → end of p2: linear becomes [A, C, D, B]
    const out = reorderStep({ phases, steps, transitions }, 'b', 'p2', 2);

    expect(out.steps.map((x) => x.uuid)).toEqual(['a', 'c', 'd', 'b']);
    const movedB = out.steps.find((x) => x.uuid === 'b')!;
    expect(movedB.phaseUuid).toBe('p2');
    expect(out.transitions.filter((t) => t.kind === WorkflowTransitionKind.Forward).map((t) => `${t.fromStepUuid}->${t.toStepUuid}`))
      .toEqual(['a->c', 'c->d', 'd->b']);
  });

  it('preserves Backward and Bounce transitions whose endpoints still exist', () => {
    const phases = [p('ph', 'Phase', 0)];
    const steps = [
      s('a', 'ph', 'A', 0),
      s('b', 'ph', 'B', 1),
      s('c', 'ph', 'C', 2),
    ];
    const transitions = [
      tx('f1', 'a', 'b', WorkflowTransitionKind.Forward),
      tx('f2', 'b', 'c', WorkflowTransitionKind.Forward),
      tx('back', 'c', 'b', WorkflowTransitionKind.Backward),
      tx('bnc', 'c', 'a', WorkflowTransitionKind.Bounce),
    ];

    // Move C above A → [C, A, B]
    const out = reorderStep({ phases, steps, transitions }, 'c', 'ph', 0);

    const forward = out.transitions.filter((t) => t.kind === WorkflowTransitionKind.Forward);
    expect(forward.map((t) => `${t.fromStepUuid}->${t.toStepUuid}`)).toEqual(['c->a', 'a->b']);

    const back = out.transitions.find((t) => t.kind === WorkflowTransitionKind.Backward);
    expect(back).toBeDefined();
    expect(back!.fromStepUuid).toBe('c');
    expect(back!.toStepUuid).toBe('b');

    const bounce = out.transitions.find((t) => t.kind === WorkflowTransitionKind.Bounce);
    expect(bounce).toBeDefined();
    expect(bounce!.fromStepUuid).toBe('c');
    expect(bounce!.toStepUuid).toBe('a');
  });

  it('reuses existing Forward transition uuids when the new chain happens to match an existing pair', () => {
    const phases = [p('ph', 'Phase', 0)];
    const steps = [
      s('a', 'ph', 'A', 0),
      s('b', 'ph', 'B', 1),
      s('c', 'ph', 'C', 2),
    ];
    const transitions = [
      tx('keep-ab', 'a', 'b', WorkflowTransitionKind.Forward),
      tx('keep-bc', 'b', 'c', WorkflowTransitionKind.Forward),
    ];

    // No-op move (insert C at index 2 in same phase) — chain stays [a→b, b→c]
    const out = reorderStep({ phases, steps, transitions }, 'c', 'ph', 2);
    const forward = out.transitions.filter((t) => t.kind === WorkflowTransitionKind.Forward);
    expect(forward.find((t) => t.fromStepUuid === 'a' && t.toStepUuid === 'b')!.uuid).toBe('keep-ab');
    expect(forward.find((t) => t.fromStepUuid === 'b' && t.toStepUuid === 'c')!.uuid).toBe('keep-bc');
  });

  it('returns unchanged when moved step does not exist', () => {
    const phases = [p('ph', 'Phase', 0)];
    const steps = [s('a', 'ph', 'A', 0)];
    const transitions: WorkflowTransition[] = [];
    const out = reorderStep({ phases, steps, transitions }, 'missing', 'ph', 0);
    expect(out.steps).toBe(steps);
    expect(out.transitions).toBe(transitions);
  });
});

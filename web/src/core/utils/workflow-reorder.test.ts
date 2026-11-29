import { describe, expect, it } from 'vitest';
import { MoveDirection, canMoveStep, moveStepBy, normalizePositions, reorderStep, toggleConnection } from './workflow-reorder';
import {
  WorkflowStepBehavior,
  type WorkflowPhase,
  type WorkflowStep,
  type WorkflowConnection,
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
function cx(uuid: string, from: string, to: string): WorkflowConnection {
  return { uuid, fromStepUuid: from, toStepUuid: to, label: null };
}

describe('reorderStep', () => {
  it('within-phase reorder recomputes positions', () => {
    const phases = [p('ph', 'Phase', 0)];
    const steps = [
      s('a', 'ph', 'A', 0),
      s('b', 'ph', 'B', 1),
      s('c', 'ph', 'C', 2),
      s('d', 'ph', 'D', 3),
    ];
    const connections = [
      cx('c1', 'a', 'b'),
      cx('c2', 'b', 'c'),
      cx('c3', 'c', 'd'),
    ];

    // Move C above B → [A, C, B, D]
    const out = reorderStep({ phases, steps, connections }, 'c', 'ph', 1);

    expect(out.steps.map((x) => x.uuid)).toEqual(['a', 'c', 'b', 'd']);
    expect(out.steps.map((x) => x.position)).toEqual([0, 1, 2, 3]);
    expect(out.connections.map((c) => `${c.fromStepUuid}->${c.toStepUuid}`).sort())
      .toEqual(['a->b', 'b->c', 'c->d'].sort());
  });

  it('cross-phase move updates phaseUuid and preserves valid connections', () => {
    const phases = [p('p1', 'P1', 0), p('p2', 'P2', 1)];
    const steps = [
      s('a', 'p1', 'A', 0),
      s('b', 'p1', 'B', 1),
      s('c', 'p2', 'C', 2),
      s('d', 'p2', 'D', 3),
    ];
    const connections = [
      cx('c1', 'a', 'b'),
      cx('c2', 'b', 'c'),
      cx('c3', 'c', 'd'),
    ];

    // Move B from p1 → end of p2: linear becomes [A, C, D, B]
    const out = reorderStep({ phases, steps, connections }, 'b', 'p2', 2);

    expect(out.steps.map((x) => x.uuid)).toEqual(['a', 'c', 'd', 'b']);
    const movedB = out.steps.find((x) => x.uuid === 'b')!;
    expect(movedB.phaseUuid).toBe('p2');
    expect(out.connections.map((c) => `${c.fromStepUuid}->${c.toStepUuid}`).sort())
      .toEqual(['a->b', 'b->c', 'c->d'].sort());
  });

  it('preserves connections whose endpoints still exist', () => {
    const phases = [p('ph', 'Phase', 0)];
    const steps = [
      s('a', 'ph', 'A', 0),
      s('b', 'ph', 'B', 1),
      s('c', 'ph', 'C', 2),
    ];
    const connections = [
      cx('f1', 'a', 'b'),
      cx('f2', 'b', 'c'),
      cx('back', 'c', 'b'),
      cx('skip', 'c', 'a'),
    ];

    // Move C above A → [C, A, B]
    const out = reorderStep({ phases, steps, connections }, 'c', 'ph', 0);

    expect(out.steps.map((x) => x.uuid)).toEqual(['c', 'a', 'b']);
    expect(out.connections.map((c) => `${c.fromStepUuid}->${c.toStepUuid}`).sort())
      .toEqual(['a->b', 'b->c', 'c->a', 'c->b'].sort());
  });

  it('reuses existing connection uuids', () => {
    const phases = [p('ph', 'Phase', 0)];
    const steps = [
      s('a', 'ph', 'A', 0),
      s('b', 'ph', 'B', 1),
      s('c', 'ph', 'C', 2),
    ];
    const connections = [
      cx('keep-ab', 'a', 'b'),
      cx('keep-bc', 'b', 'c'),
    ];

    // No-op move (insert C at index 2 in same phase) — connections preserved
    const out = reorderStep({ phases, steps, connections }, 'c', 'ph', 2);
    expect(out.connections.find((c) => c.fromStepUuid === 'a' && c.toStepUuid === 'b')!.uuid).toBe('keep-ab');
    expect(out.connections.find((c) => c.fromStepUuid === 'b' && c.toStepUuid === 'c')!.uuid).toBe('keep-bc');
  });

  it('returns unchanged when moved step does not exist', () => {
    const phases = [p('ph', 'Phase', 0)];
    const steps = [s('a', 'ph', 'A', 0)];
    const connections: WorkflowConnection[] = [];
    const out = reorderStep({ phases, steps, connections }, 'missing', 'ph', 0);
    expect(out.steps).toBe(steps);
    expect(out.connections).toBe(connections);
  });
});

describe('moveStepBy', () => {
  const phases = [p('p1', 'One', 0), p('p2', 'Two', 1), p('p3', 'Empty', 2)];
  const steps = [s('a', 'p1', 'A', 0), s('b', 'p1', 'B', 1), s('c', 'p2', 'C', 2)];
  const connections = [cx('c1', 'a', 'c')];
  const tree = { phases, steps, connections };
  const order = (out: { steps: WorkflowStep[] }) =>
    [...out.steps].sort((x, y) => x.position - y.position).map((st) => `${st.uuid}:${st.phaseUuid}`);

  it('swaps with the neighbour inside a phase', () => {
    expect(order(moveStepBy(tree, 'b', MoveDirection.Up))).toEqual(['b:p1', 'a:p1', 'c:p2']);
    expect(order(moveStepBy(tree, 'a', MoveDirection.Down))).toEqual(['b:p1', 'a:p1', 'c:p2']);
  });

  it('crosses into the neighbouring phase at the edges', () => {
    expect(order(moveStepBy(tree, 'c', MoveDirection.Up))).toEqual(['a:p1', 'b:p1', 'c:p1']);
    expect(order(moveStepBy(tree, 'b', MoveDirection.Down))).toEqual(['a:p1', 'b:p2', 'c:p2']);
    expect(order(moveStepBy(tree, 'c', MoveDirection.Down))).toEqual(['a:p1', 'b:p1', 'c:p3']);
  });

  it('keeps connections and reports when a move is impossible', () => {
    expect(moveStepBy(tree, 'b', MoveDirection.Up).connections).toEqual(connections);
    expect(canMoveStep(tree, 'a', MoveDirection.Up)).toBe(false);
    expect(canMoveStep(tree, 'a', MoveDirection.Down)).toBe(true);
    const lastTree = { phases, steps: [...steps.slice(0, 2), s('c', 'p3', 'C', 2)], connections };
    expect(canMoveStep(lastTree, 'c', MoveDirection.Down)).toBe(false);
  });
});

describe('normalizePositions', () => {
  it('renumbers steps to follow the new phase order', () => {
    const phases = [p('p1', 'One', 1), p('p2', 'Two', 0)];
    const steps = [s('a', 'p1', 'A', 0), s('b', 'p2', 'B', 1)];
    const out = normalizePositions({ phases, steps, connections: [] });
    expect(out.phases.map((x) => `${x.uuid}:${x.position}`)).toEqual(['p2:0', 'p1:1']);
    expect(out.steps.map((x) => `${x.uuid}:${x.position}`)).toEqual(['b:0', 'a:1']);
  });
});

describe('toggleConnection', () => {
  const existing = [{ uuid: 'keep', fromStepUuid: 'a', toStepUuid: 'c', label: 'Hotfix' }];

  it('adds a new connection and keeps existing ones untouched', () => {
    const out = toggleConnection(existing, 'a', 'b', true);
    expect(out[0]).toBe(existing[0]);
    expect(out[1]).toMatchObject({ fromStepUuid: 'a', toStepUuid: 'b', label: null });
    expect(toggleConnection(existing, 'a', 'c', true)).toBe(existing);
  });

  it('removes only the matching connection', () => {
    expect(toggleConnection(existing, 'a', 'c', false)).toEqual([]);
    expect(toggleConnection(existing, 'a', 'b', false)).toEqual(existing);
  });
});

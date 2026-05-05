import { describe, it, expect } from 'vitest';
import { buildSquadTree, collectDescendantUuids } from './build-squad-tree';
import type { SquadTreeNode } from '@/core/types/domain';

function node(id: number, parentId: number | null, name: string): SquadTreeNode {
  return {
    id,
    uuid: `u${id}`,
    name,
    description: null,
    color: '#000',
    workspaceId: 1,
    parent: null,
    parentId,
    memberCount: 0,
  } as unknown as SquadTreeNode;
}

describe('buildSquadTree', () => {
  it('returns roots with empty children when no parents are set', () => {
    const flat = [node(1, null, 'A'), node(2, null, 'B')];
    const tree = buildSquadTree(flat);
    expect(tree).toHaveLength(2);
    expect(tree[0].squad.name).toBe('A');
    expect(tree[0].children).toHaveLength(0);
  });

  it('nests children under their parent', () => {
    const flat = [node(1, null, 'A'), node(2, 1, 'A.1'), node(3, 2, 'A.1.1')];
    const tree = buildSquadTree(flat);
    expect(tree).toHaveLength(1);
    expect(tree[0].children[0].squad.name).toBe('A.1');
    expect(tree[0].children[0].children[0].squad.name).toBe('A.1.1');
    expect(tree[0].depth).toBe(0);
    expect(tree[0].children[0].depth).toBe(1);
    expect(tree[0].children[0].children[0].depth).toBe(2);
  });

  it('preserves input order among siblings', () => {
    const flat = [node(1, null, 'A'), node(2, null, 'B'), node(3, null, 'C')];
    const tree = buildSquadTree(flat);
    expect(tree.map((n) => n.squad.name)).toEqual(['A', 'B', 'C']);
  });

  it('treats orphans (parentId pointing nowhere) as roots', () => {
    const flat = [node(1, 99, 'orphan'), node(2, null, 'real')];
    const tree = buildSquadTree(flat);
    expect(tree).toHaveLength(2);
  });

  it('assigns depth correctly when child appears before parent', () => {
    const flat = [node(2, 1, 'A.1'), node(1, null, 'A')];
    const tree = buildSquadTree(flat);
    expect(tree[0].depth).toBe(0);
    expect(tree[0].children[0].depth).toBe(1);
  });
});

describe('collectDescendantUuids', () => {
  it('returns the squad and all descendants', () => {
    const flat = [node(1, null, 'A'), node(2, 1, 'A.1'), node(3, 2, 'A.1.1'), node(4, null, 'B')];
    const set = collectDescendantUuids(flat, 'u1');
    expect(set).toEqual(new Set(['u1', 'u2', 'u3']));
  });

  it('returns just the squad when it has no children', () => {
    const flat = [node(1, null, 'A')];
    expect(collectDescendantUuids(flat, 'u1')).toEqual(new Set(['u1']));
  });
});

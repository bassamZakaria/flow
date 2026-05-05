import type { SquadTreeNode } from '@/core/types/domain';

export interface SquadTreeNodeWithChildren {
  squad: SquadTreeNode;
  depth: number;
  children: SquadTreeNodeWithChildren[];
}

/** Build a nested tree from a flat list. Stable input order is preserved. */
export function buildSquadTree(flat: SquadTreeNode[]): SquadTreeNodeWithChildren[] {
  const byId = new Map<number, SquadTreeNodeWithChildren>();
  for (const s of flat) {
    byId.set(s.id, { squad: s, depth: 0, children: [] });
  }
  const roots: SquadTreeNodeWithChildren[] = [];
  for (const s of flat) {
    const wrap = byId.get(s.id)!;
    if (s.parentId != null && byId.has(s.parentId)) {
      const parent = byId.get(s.parentId)!;
      parent.children.push(wrap);
    } else {
      roots.push(wrap);
    }
  }
  function fix(n: SquadTreeNodeWithChildren, d: number) {
    n.depth = d;
    for (const c of n.children) fix(c, d + 1);
  }
  for (const r of roots) fix(r, 0);
  return roots;
}

/** Return the set of UUIDs covering the given squad and all of its descendants. */
export function collectDescendantUuids(
  flat: SquadTreeNode[],
  squadUuid: string,
): Set<string> {
  const root = flat.find((s) => s.uuid === squadUuid);
  if (!root) return new Set();
  const out = new Set<string>([root.uuid]);
  let frontier: number[] = [root.id];
  while (frontier.length) {
    const next: number[] = [];
    for (const s of flat) {
      if (s.parentId != null && frontier.includes(s.parentId)) {
        out.add(s.uuid);
        next.push(s.id);
      }
    }
    frontier = next;
  }
  return out;
}

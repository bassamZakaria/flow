import dagre from '@dagrejs/dagre';
import type { Edge, Node } from '@xyflow/react';
import type { SquadMember, SquadTreeNode } from '@/core/types/domain';

export interface SquadNodeData {
  kind: 'squad';
  squad: SquadTreeNode;
  expanded: boolean;
  hasChildren: boolean;
  isRoot?: boolean;
  [key: string]: unknown;
}

export interface UserNodeData {
  kind: 'user';
  member: SquadMember;
  squadUuid: string;
  totalCapacityPercent?: number;
  [key: string]: unknown;
}

export interface RootNodeData {
  kind: 'root';
  workspaceName: string;
  [key: string]: unknown;
}

export type AnyNodeData = SquadNodeData | UserNodeData | RootNodeData;

const SQUAD_W = 260;
const SQUAD_H = 72;
const USER_W = 240;
const USER_H = 58;
const ROOT_W = 220;
const ROOT_H = 56;

export interface BuildTreeArgs {
  squads: SquadTreeNode[];
  members: Record<string, SquadMember[]>; // keyed by squad uuid
  expandedSquads: Set<string>;
  workspaceName: string;
  totalCapacityByUser?: Record<string, number>;
}

export function buildTree({
  squads,
  members,
  expandedSquads,
  workspaceName,
  totalCapacityByUser,
}: BuildTreeArgs): { nodes: Node<AnyNodeData>[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph({ compound: false });
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: 'TB', nodesep: 24, ranksep: 60, marginx: 20, marginy: 20 });

  const ROOT_ID = '__root__';
  g.setNode(ROOT_ID, { width: ROOT_W, height: ROOT_H });

  const childrenOf = new Map<number | null, SquadTreeNode[]>();
  for (const s of squads) {
    const key = s.parentId ?? null;
    const arr = childrenOf.get(key) ?? [];
    arr.push(s);
    childrenOf.set(key, arr);
  }
  const hasChildren = (squadId: number) => (childrenOf.get(squadId)?.length ?? 0) > 0;

  const nodes: Node<AnyNodeData>[] = [];
  const edges: Edge[] = [];

  nodes.push({
    id: ROOT_ID,
    type: 'squadRoot',
    position: { x: 0, y: 0 },
    data: { kind: 'root', workspaceName },
    draggable: false,
    selectable: false,
  });

  const squadById = new Map<number, SquadTreeNode>();
  for (const s of squads) squadById.set(s.id, s);

  // Determine visible squads: root always visible; a squad is visible if all its ancestors are expanded.
  const visible = new Set<string>();
  function walk(parentId: number | null, ancestorsExpanded: boolean) {
    const kids = childrenOf.get(parentId) ?? [];
    for (const s of kids) {
      if (ancestorsExpanded) visible.add(s.uuid);
      const childAncestorsExpanded = ancestorsExpanded && expandedSquads.has(s.uuid);
      walk(s.id, childAncestorsExpanded);
    }
  }
  walk(null, true);

  for (const s of squads) {
    if (!visible.has(s.uuid)) continue;
    g.setNode(s.uuid, { width: SQUAD_W, height: SQUAD_H });
    nodes.push({
      id: s.uuid,
      type: 'squad',
      position: { x: 0, y: 0 },
      data: {
        kind: 'squad',
        squad: s,
        expanded: expandedSquads.has(s.uuid),
        hasChildren: hasChildren(s.id),
      },
    });

    const parentKey = s.parentId
      ? squadById.get(s.parentId)?.uuid && visible.has(squadById.get(s.parentId)!.uuid)
        ? squadById.get(s.parentId)!.uuid
        : ROOT_ID
      : ROOT_ID;
    g.setEdge(parentKey, s.uuid);
    edges.push({
      id: `e-${parentKey}-${s.uuid}`,
      source: parentKey,
      target: s.uuid,
      type: 'smoothstep',
      animated: false,
    });
  }

  // User leaves — only for expanded squads.
  for (const s of squads) {
    if (!expandedSquads.has(s.uuid)) continue;
    if (!visible.has(s.uuid)) continue;
    const mems = members[s.uuid] ?? [];
    for (const m of mems) {
      const userNodeId = `u-${s.uuid}-${m.user.uuid}`;
      g.setNode(userNodeId, { width: USER_W, height: USER_H });
      nodes.push({
        id: userNodeId,
        type: 'user',
        position: { x: 0, y: 0 },
        data: {
          kind: 'user',
          member: m,
          squadUuid: s.uuid,
          totalCapacityPercent: totalCapacityByUser?.[m.user.uuid],
        },
      });
      g.setEdge(s.uuid, userNodeId);
      edges.push({
        id: `e-${s.uuid}-${userNodeId}`,
        source: s.uuid,
        target: userNodeId,
        type: 'smoothstep',
      });
    }
  }

  dagre.layout(g);

  for (const n of nodes) {
    const layout = g.node(n.id);
    if (!layout) continue;
    const w = n.id === ROOT_ID ? ROOT_W : n.type === 'user' ? USER_W : SQUAD_W;
    const h = n.id === ROOT_ID ? ROOT_H : n.type === 'user' ? USER_H : SQUAD_H;
    n.position = { x: layout.x - w / 2, y: layout.y - h / 2 };
  }

  return { nodes, edges };
}

export function isDescendant(
  squads: { id: number; parentId?: number | null }[],
  ancestorId: number,
  candidateId: number,
): boolean {
  const byId = new Map(squads.map((s) => [s.id, s]));
  let cur: number | null | undefined = candidateId;
  const seen = new Set<number>();
  while (cur) {
    if (cur === ancestorId) return true;
    if (seen.has(cur)) return false;
    seen.add(cur);
    cur = byId.get(cur)?.parentId ?? null;
  }
  return false;
}

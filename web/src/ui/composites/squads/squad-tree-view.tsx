import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  type Node,
  type NodeTypes,
  type OnSelectionChangeParams,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useQueries } from '@tanstack/react-query';
import {
  useReparentSquad,
  useAddSquadMember,
  useRemoveSquadMember,
  useSquadTree,
} from '@/core/hooks/use-squads';
import { squadsApi } from '@/core/api/endpoints/squads.api';
import {
  SquadMember,
  SquadTreeNode,
  SquadRole,
} from '@/core/types/domain';
import { useToast } from '@/ui/composites/shared/toast';
import { graphColors } from '@/ui/tokens';
import { SquadNodeView, SquadRootNodeView } from './squad-node';
import { UserLeafNodeView } from './user-leaf-node';
import { buildTree, isDescendant, type AnyNodeData } from './tree-layout';
import { CapacityPopover } from './capacity-popover';

const nodeTypes: NodeTypes = {
  squad: SquadNodeView,
  squadRoot: SquadRootNodeView,
  user: UserLeafNodeView,
};

interface Props {
  workspaceUuid: string;
  workspaceName: string;
}

interface DropPopover {
  x: number;
  y: number;
  userUuid: string;
  userName: string;
  fromSquadUuid: string;
  toSquadUuid: string;
  toSquadName: string;
  existingCapacity: number;
  role: SquadRole;
}

export function SquadTreeView({ workspaceUuid, workspaceName }: Props) {
  return (
    <ReactFlowProvider>
      <TreeInner workspaceUuid={workspaceUuid} workspaceName={workspaceName} />
    </ReactFlowProvider>
  );
}

function TreeInner({ workspaceUuid, workspaceName }: Props) {
  const toast = useToast();
  const { data: treeData, isLoading } = useSquadTree(workspaceUuid);
  const squads: SquadTreeNode[] = useMemo(() => treeData?.items ?? [], [treeData]);

  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  // Auto-expand all squads on first load so users see the full tree.
  useEffect(() => {
    if (squads.length > 0 && expanded.size === 0) {
      setExpanded(new Set(squads.map((s) => s.uuid)));
    }
  }, [squads, expanded.size]);

  // Fetch members for every expanded squad.
  const memberQueries = useQueries({
    queries: squads
      .filter((s) => expanded.has(s.uuid))
      .map((s) => ({
        queryKey: ['squad-members', s.uuid],
        queryFn: () => squadsApi.listMembers(s.uuid),
      })),
  });

  const members: Record<string, SquadMember[]> = useMemo(() => {
    const out: Record<string, SquadMember[]> = {};
    const expandedSquads = squads.filter((s) => expanded.has(s.uuid));
    expandedSquads.forEach((s, i) => {
      out[s.uuid] = memberQueries[i]?.data ?? [];
    });
    return out;
  }, [squads, expanded, memberQueries]);

  const totalCapacityByUser = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const list of Object.values(members)) {
      for (const m of list) {
        totals[m.user.uuid] = (totals[m.user.uuid] ?? 0) + (m.capacityPercent ?? 0);
      }
    }
    return totals;
  }, [members]);

  const { nodes: layoutNodes, edges: layoutEdges } = useMemo(
    () =>
      buildTree({
        squads,
        members,
        expandedSquads: expanded,
        workspaceName,
        totalCapacityByUser,
      }),
    [squads, members, expanded, workspaceName, totalCapacityByUser],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<AnyNodeData>>(layoutNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(layoutEdges);

  useEffect(() => {
    setNodes(layoutNodes);
    setEdges(layoutEdges);
  }, [layoutNodes, layoutEdges, setNodes, setEdges]);

  const reparent = useReparentSquad();
  const addMember = useAddSquadMember();
  const removeMember = useRemoveSquadMember();

  const [dropPopover, setDropPopover] = useState<DropPopover | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const onSelectionChange = useCallback((params: OnSelectionChangeParams) => {
    setSelectedIds(new Set(params.nodes.map((n) => n.id)));
  }, []);

  function toggleExpand(squadUuid: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(squadUuid)) next.delete(squadUuid);
      else next.add(squadUuid);
      return next;
    });
  }

  // Intercept clicks to handle expand toggle on squad nodes.
  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node<AnyNodeData>) => {
      if (node.type !== 'squad') return;
      const data = node.data;
      if (data.kind !== 'squad') return;
      // Only toggle when the user clicked the chevron area (data-toggle-expand).
      const target = _.target as HTMLElement;
      if (target.closest('[data-toggle-expand="true"]')) {
        toggleExpand(data.squad.uuid);
      }
    },
    [],
  );

  // Handle node drag stop — determine drop target via DOM hit test.
  const onNodeDragStop = useCallback(
    (event: React.MouseEvent, draggedNode: Node<AnyNodeData>) => {
      const el = document.elementFromPoint(
        (event as unknown as MouseEvent).clientX,
        (event as unknown as MouseEvent).clientY,
      );
      if (!el) return;
      const target = el.closest('[data-node-kind]') as HTMLElement | null;
      if (!target || target === (event.target as HTMLElement)) return;

      const targetKind = target.getAttribute('data-node-kind');
      const data = draggedNode.data;

      const selectedNodes = nodes.filter((n) => selectedIds.has(n.id) && n.id !== draggedNode.id);
      const bulk = selectedNodes.length > 0;
      const movingNodes: Node<AnyNodeData>[] = bulk
        ? [draggedNode, ...selectedNodes]
        : [draggedNode];

      // === Case 1: reparent squad(s) ===
      if (data.kind === 'squad') {
        let newParentUuid: string | null = null;
        if (targetKind === 'root') newParentUuid = null;
        else if (targetKind === 'squad')
          newParentUuid = target.getAttribute('data-squad-uuid');
        else return;

        const squadsToMove = movingNodes.filter(
          (n): n is Node<AnyNodeData> & { data: Extract<AnyNodeData, { kind: 'squad' }> } =>
            n.data.kind === 'squad',
        );

        const promises = squadsToMove
          .filter((n) => {
            const dragSquad = n.data.squad;
            if (newParentUuid === dragSquad.uuid) return false;
            if (newParentUuid) {
              const target = squads.find((s) => s.uuid === newParentUuid);
              if (target && isDescendant(squads, dragSquad.id, target.id)) {
                toast.error(`Can't move "${dragSquad.name}" into its own descendant`);
                return false;
              }
            }
            return true;
          })
          .map((n) =>
            reparent.mutateAsync({ uuid: n.data.squad.uuid, parentUuid: newParentUuid }),
          );

        if (promises.length === 0) {
          setNodes(layoutNodes);
          return;
        }

        Promise.allSettled(promises).then((results) => {
          const ok = results.filter((r) => r.status === 'fulfilled').length;
          const failed = results.length - ok;
          if (failed === 0) toast.success(`Moved ${ok} ${ok === 1 ? 'squad' : 'squads'}`);
          else toast.error(`${ok} moved, ${failed} failed`);
        });
        return;
      }

      // === Case 2: user leaf dropped on squad ===
      if (data.kind === 'user' && targetKind === 'squad') {
        const toSquadUuid = target.getAttribute('data-squad-uuid');
        if (!toSquadUuid) return;
        if (toSquadUuid === data.squadUuid) {
          setNodes(layoutNodes);
          return;
        }
        const toSquad = squads.find((s) => s.uuid === toSquadUuid);
        if (!toSquad) return;

        const existingInTarget = (members[toSquadUuid] ?? []).find(
          (m) => m.user.uuid === data.member.user.uuid,
        );
        if (existingInTarget) {
          toast.info(`${data.member.user.firstName} is already in ${toSquad.name}`);
          setNodes(layoutNodes);
          return;
        }

        setDropPopover({
          x: (event as unknown as MouseEvent).clientX,
          y: (event as unknown as MouseEvent).clientY,
          userUuid: data.member.user.uuid,
          userName: `${data.member.user.firstName} ${data.member.user.lastName}`,
          fromSquadUuid: data.squadUuid,
          toSquadUuid,
          toSquadName: toSquad.name,
          existingCapacity: data.member.capacityPercent,
          role: data.member.role,
        });
        return;
      }

      // Reset position if drop was invalid.
      setNodes(layoutNodes);
    },
    [nodes, selectedIds, squads, reparent, toast, members, layoutNodes, setNodes],
  );

  function confirmDropPopover(capacity: number, moveInstead: boolean) {
    if (!dropPopover) return;
    const { userUuid, fromSquadUuid, toSquadUuid, toSquadName, role, userName } = dropPopover;

    const doAdd = () =>
      addMember.mutateAsync({
        squadUuid: toSquadUuid,
        userUuid,
        role,
        capacityPercent: capacity,
      });

    if (moveInstead) {
      removeMember
        .mutateAsync({ squadUuid: fromSquadUuid, userUuid })
        .then(doAdd)
        .then(() => toast.success(`${userName} moved to ${toSquadName}`))
        .catch(() => toast.error('Failed to move member'));
    } else {
      doAdd()
        .then(() => toast.success(`${userName} added to ${toSquadName}`))
        .catch(() => toast.error('Failed to add member'));
    }
    setDropPopover(null);
  }

  if (isLoading) {
    return (
      <div className="flex h-[520px] items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700">
        <div className="text-sm text-slate-500 dark:text-slate-400">Loading tree...</div>
      </div>
    );
  }

  return (
    <div
      className="relative h-[640px] rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/50"
      data-cy="squad-tree-view"
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onNodeDragStop={onNodeDragStop}
        onSelectionChange={onSelectionChange}
        nodeTypes={nodeTypes}
        fitView
        minZoom={0.3}
        maxZoom={1.5}
        selectionOnDrag
        multiSelectionKeyCode="Shift"
        panOnDrag={[1, 2]}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={18} size={1} color={graphColors.gridLight} />
        <MiniMap
          pannable
          zoomable
          nodeStrokeWidth={3}
          nodeColor={(n) => {
            const d = n.data as AnyNodeData | undefined;
            if (d?.kind === 'squad') return d.squad.color;
            if (d?.kind === 'user') return graphColors.edgeExplicit;
            return graphColors.edgeImplicit;
          }}
          className="!bg-white dark:!bg-slate-800"
        />
        <Controls showInteractive={false} />
      </ReactFlow>

      <div className="pointer-events-none absolute left-3 top-3 rounded-md bg-white/90 px-2.5 py-1.5 text-tiny text-slate-600 shadow-sm dark:bg-slate-800/90 dark:text-slate-300">
        Drag squads to reparent • Drag users to reassign • Shift-click for multi-select
      </div>

      {dropPopover && (
        <CapacityPopover
          x={dropPopover.x}
          y={dropPopover.y}
          userName={dropPopover.userName}
          toSquadName={dropPopover.toSquadName}
          initialCapacity={dropPopover.existingCapacity}
          onCancel={() => setDropPopover(null)}
          onConfirm={confirmDropPopover}
        />
      )}
    </div>
  );
}

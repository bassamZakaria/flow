import { useMemo, useEffect } from 'react';
import {
  ReactFlow, ReactFlowProvider, Background, Controls,
  type Node, type Edge, type Connection, type NodeChange, type EdgeChange,
  applyNodeChanges, applyEdgeChanges, addEdge, MarkerType,
} from '@xyflow/react';
import dagre from '@dagrejs/dagre';
import '@xyflow/react/dist/style.css';
import type { WorkflowVersionTree } from '@/core/types/workflow';
import { WorkflowTransitionKind } from '@/core/types/workflow';

interface Props { tree: WorkflowVersionTree; onChange: (next: WorkflowVersionTree) => void; onSelectStep: (uuid: string) => void; }

export function WorkflowViewGraph(props: Props) {
  return <ReactFlowProvider><Inner {...props} /></ReactFlowProvider>;
}

function Inner({ tree, onChange, onSelectStep }: Props) {
  const nodes = useMemo<Node[]>(() => tree.steps.map(s => {
    const phase = tree.phases.find(p => p.uuid === s.phaseUuid);
    return {
      id: s.uuid,
      data: { label: s.name },
      position: { x: s.canvasX ?? 0, y: s.canvasY ?? 0 },
      style: {
        background: 'white', border: `2px solid ${phase?.color ?? '#6366F1'}`,
        borderRadius: 8, padding: 8, minWidth: 140, fontSize: 12,
      },
    };
  }), [tree.steps, tree.phases]);

  const edges = useMemo<Edge[]>(() => tree.transitions.map(t => ({
    id: t.uuid, source: t.fromStepUuid, target: t.toStepUuid,
    type: 'default',
    animated: t.kind === WorkflowTransitionKind.Bounce,
    style: t.kind === WorkflowTransitionKind.Bounce ? { stroke: '#F59E0B', strokeDasharray: '4 4' } : undefined,
    markerEnd: { type: MarkerType.ArrowClosed },
    label: t.label ?? undefined,
  })), [tree.transitions]);

  useEffect(() => {
    const missingPositions = tree.steps.some(s => s.canvasX == null || s.canvasY == null);
    if (!missingPositions) return;
    const g = new dagre.graphlib.Graph(); g.setDefaultEdgeLabel(() => ({})); g.setGraph({ rankdir: 'TB' });
    tree.steps.forEach(s => g.setNode(s.uuid, { width: 160, height: 56 }));
    tree.transitions.forEach(t => g.setEdge(t.fromStepUuid, t.toStepUuid));
    dagre.layout(g);
    onChange({
      ...tree,
      steps: tree.steps.map(s => {
        const n = g.node(s.uuid);
        return n ? { ...s, canvasX: n.x - 80, canvasY: n.y - 28 } : s;
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree.steps.length, tree.transitions.length]);

  function onNodesChange(changes: NodeChange[]) {
    const updated = applyNodeChanges(changes, nodes);
    onChange({
      ...tree,
      steps: tree.steps.map(s => {
        const n = updated.find(x => x.id === s.uuid);
        return n ? { ...s, canvasX: n.position.x, canvasY: n.position.y } : s;
      }),
    });
  }

  function onEdgesChange(changes: EdgeChange[]) {
    const remaining = applyEdgeChanges(changes, edges);
    const remainingIds = new Set(remaining.map(e => e.id));
    onChange({ ...tree, transitions: tree.transitions.filter(t => remainingIds.has(t.uuid)) });
  }

  function onConnect(c: Connection) {
    if (!c.source || !c.target) return;
    const newEdges = addEdge({ ...c, id: crypto.randomUUID() }, edges);
    const newOnes = newEdges.filter(e => !edges.find(o => o.id === e.id));
    onChange({
      ...tree,
      transitions: [
        ...tree.transitions,
        ...newOnes.map(e => ({
          uuid: e.id, fromStepUuid: e.source!, toStepUuid: e.target!,
          kind: WorkflowTransitionKind.Forward, label: null,
        })),
      ],
    });
  }

  return (
    <div className="h-full w-full">
      <ReactFlow
        nodes={nodes} edges={edges}
        onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect}
        onNodeClick={(_, n) => onSelectStep(n.id)}
        fitView
      >
        <Background />
        <Controls />
      </ReactFlow>
    </div>
  );
}

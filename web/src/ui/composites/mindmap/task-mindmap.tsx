import { useEffect, useMemo } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  useReactFlow,
  Handle,
  Position,
  MarkerType,
  type Node,
  type Edge,
  type NodeProps,
  type NodeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from '@dagrejs/dagre';
import { useQueries } from '@tanstack/react-query';
import type { Task, TaskDependency } from '@/core/types/domain';
import { tasksApi } from '@/core/api/endpoints/tasks.api';
import { displayStatus, formatTaskNumber } from '@/core/utils/formatters';
import { graphColors } from '@/ui/tokens';

interface Props {
  tasks: Task[];
  projectKey: string;
  onTaskClick: (task: Task) => void;
}

interface TaskNodeData extends Record<string, unknown> {
  task: Task;
  projectKey: string;
  onClick: (task: Task) => void;
}

const NODE_W = 220;
const NODE_H = 80;

function priorityColor(priority: string): string {
  switch (priority) {
    case 'URGENT':
      return 'border-l-red-500';
    case 'HIGH':
      return 'border-l-orange-500';
    case 'MEDIUM':
      return 'border-l-amber-500';
    case 'LOW':
      return 'border-l-blue-400';
    default:
      return 'border-l-slate-300 dark:border-l-slate-600';
  }
}

function TaskNode({ data }: NodeProps<Node<TaskNodeData>>) {
  const { task, projectKey, onClick } = data;
  return (
    <button
      type="button"
      onClick={() => onClick(task)}
      className={`flex w-[220px] flex-col gap-0.5 rounded-md border border-slate-200 border-l-4 bg-white p-2.5 text-left shadow-sm hover:shadow-md dark:border-slate-700 dark:bg-slate-800 ${priorityColor(task.priority)}`}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-0 !bg-slate-400" />
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0 !bg-slate-400" />
      <div className="flex items-center gap-1.5 text-2xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
        <span className="font-mono">{formatTaskNumber(projectKey, task.taskNumber)}</span>
        <span className="truncate">{displayStatus(task).label}</span>
      </div>
      <div className="line-clamp-2 text-xs font-medium text-slate-900 dark:text-slate-100">{task.title}</div>
    </button>
  );
}

const nodeTypes: NodeTypes = { task: TaskNode };

function layout(nodes: Node[], edges: Edge[]): Node[] {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'LR', nodesep: 30, ranksep: 80 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const n of nodes) g.setNode(n.id, { width: NODE_W, height: NODE_H });
  for (const e of edges) g.setEdge(e.source, e.target);
  dagre.layout(g);
  return nodes.map((n) => {
    const pos = g.node(n.id);
    return { ...n, position: { x: pos.x - NODE_W / 2, y: pos.y - NODE_H / 2 } };
  });
}

export function TaskMindMap({ tasks, projectKey, onTaskClick }: Props) {
  return (
    <ReactFlowProvider>
      <Inner tasks={tasks} projectKey={projectKey} onTaskClick={onTaskClick} />
    </ReactFlowProvider>
  );
}

function Inner({ tasks, projectKey, onTaskClick }: Props) {
  // Fetch dependencies for every task in parallel.
  const depQueries = useQueries({
    queries: tasks.map((t) => ({
      queryKey: ['dependencies', t.uuid],
      queryFn: () => tasksApi.listDependencies(t.uuid),
      staleTime: 30_000,
    })),
  });

  // Stable signature of the dep data so the memo doesn't churn on every
  // render (useQueries returns a fresh array reference each time).
  const depDataSignature = depQueries
    .map((q) => (q.data ?? []).map((d) => d.uuid).join(','))
    .join('|');

  const allDeps = useMemo<TaskDependency[]>(() => {
    const seen = new Set<string>();
    const out: TaskDependency[] = [];
    for (const q of depQueries) {
      const data = q.data;
      if (!data) continue;
      for (const d of data) {
        if (!seen.has(d.uuid)) {
          seen.add(d.uuid);
          out.push(d);
        }
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depDataSignature]);

  // Map taskId → uuid for dependency edges (deps reference task ids).
  const idToUuid = useMemo(() => {
    const m = new Map<number, string>();
    for (const t of tasks) m.set(t.id, t.uuid);
    return m;
  }, [tasks]);

  const initialNodes = useMemo<Node<TaskNodeData>[]>(
    () =>
      tasks.map((task) => ({
        id: task.uuid,
        type: 'task',
        position: { x: 0, y: 0 },
        data: { task, projectKey, onClick: onTaskClick },
      })),
    [tasks, projectKey, onTaskClick],
  );

  const initialEdges = useMemo<Edge[]>(() => {
    const edges: Edge[] = [];
    // Parent-child edges (purple, dashed)
    for (const t of tasks) {
      if (t.parentTaskId && idToUuid.has(t.parentTaskId)) {
        edges.push({
          id: `parent-${t.uuid}`,
          source: idToUuid.get(t.parentTaskId)!,
          target: t.uuid,
          type: 'smoothstep',
          animated: false,
          style: { stroke: graphColors.mindmap.blocked, strokeWidth: 2, strokeDasharray: '6 4' },
          label: 'subtask',
          labelStyle: { fontSize: 10, fill: graphColors.mindmap.blocked },
          labelBgStyle: { fill: 'rgba(255,255,255,0.85)' },
        });
      }
    }
    // Dependency edges (blue, solid, arrow)
    for (const d of allDeps) {
      const sourceUuid = idToUuid.get(d.predecessorTaskId);
      const targetUuid = idToUuid.get(d.successorTaskId);
      if (!sourceUuid || !targetUuid) continue;
      edges.push({
        id: `dep-${d.uuid}`,
        source: sourceUuid,
        target: targetUuid,
        type: 'smoothstep',
        animated: true,
        style: { stroke: graphColors.mindmap.dependency, strokeWidth: 2 },
        markerEnd: { type: MarkerType.ArrowClosed, color: graphColors.mindmap.dependency },
        label: 'depends on',
        labelStyle: { fontSize: 10, fill: graphColors.mindmap.dependency },
        labelBgStyle: { fill: 'rgba(255,255,255,0.85)' },
      });
    }
    return edges;
  }, [tasks, allDeps, idToUuid]);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<TaskNodeData>>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges);
  const { fitView } = useReactFlow();

  // Re-layout whenever the upstream node/edge sets change.
  useEffect(() => {
    setNodes(layout(initialNodes, initialEdges) as Node<TaskNodeData>[]);
    setEdges(initialEdges);
    // Re-fit on next paint so the freshly laid-out nodes are framed.
    requestAnimationFrame(() => {
      fitView({ padding: 0.2, duration: 250 });
    });
  }, [initialNodes, initialEdges, setNodes, setEdges, fitView]);

  if (tasks.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        No tasks yet — create some to see the mind map.
      </div>
    );
  }

  return (
    <div className="h-full w-full" data-cy="task-mindmap">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        fitView
        proOptions={{ hideAttribution: true }}
        nodesConnectable={false}
        nodesDraggable
        edgesFocusable={false}
      >
        <Background gap={16} />
        <MiniMap pannable zoomable className="hidden md:block" />
        <Controls position="bottom-right" />
      </ReactFlow>
    </div>
  );
}

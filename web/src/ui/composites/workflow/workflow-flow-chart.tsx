import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  MarkerType,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  useReactFlow,
  type Node,
  type NodeProps,
  type Edge,
  type Connection,
  type NodeChange,
  type EdgeChange,
} from '@xyflow/react';
import dagre from '@dagrejs/dagre';
import '@xyflow/react/dist/style.css';
import clsx from 'clsx';
import {
  WorkflowStepBehavior,
  WorkflowTransitionKind,
  type WorkflowVersionTree,
  type WorkflowStep,
  type ValidationReport,
} from '@/core/types/workflow';
import { Icon } from '@/ui/atoms/icon';

const NODE_WIDTH = 200;
const NODE_HEIGHT = 72;
const SWIMLANE_PAD_X = 64;
const SWIMLANE_PAD_TOP = 56;
const SWIMLANE_PAD_BOTTOM = 32;

const BEHAVIOR_LABEL: Record<WorkflowStepBehavior, string> = {
  [WorkflowStepBehavior.Plain]: 'Plain',
  [WorkflowStepBehavior.PendingGate]: 'Gate',
  [WorkflowStepBehavior.Review]: 'Review',
  [WorkflowStepBehavior.BounceCheckpoint]: 'Bounce',
  [WorkflowStepBehavior.Terminal]: 'Terminal',
};

const BEHAVIOR_TONE: Record<WorkflowStepBehavior, string> = {
  [WorkflowStepBehavior.Plain]: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
  [WorkflowStepBehavior.PendingGate]: 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400',
  [WorkflowStepBehavior.Review]: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  [WorkflowStepBehavior.BounceCheckpoint]: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  [WorkflowStepBehavior.Terminal]: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
};

interface StepNodeData extends Record<string, unknown> {
  step: WorkflowStep;
  phaseColor: string;
  hasError: boolean;
  readOnly: boolean;
  onDelete: (uuid: string) => void;
}

function StepNode({ data, selected }: NodeProps<Node<StepNodeData>>) {
  const { step, phaseColor, hasError, readOnly, onDelete } = data;
  return (
    <div
      className={clsx(
        'group relative flex w-[200px] flex-col gap-1 rounded-lg border-2 bg-white px-3 py-2 shadow-sm dark:bg-slate-800',
        hasError && 'ring-2 ring-red-500',
        selected && 'shadow-md',
      )}
      style={{ borderColor: phaseColor }}
    >
      <Handle type="target" position={Position.Top} style={{ background: phaseColor, width: 8, height: 8 }} />
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: phaseColor }} aria-hidden />
        <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">{step.name}</span>
        {!readOnly && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onDelete(step.uuid); }}
            aria-label={`Delete ${step.name}`}
            className="ml-auto opacity-0 transition-opacity hover:text-red-600 group-hover:opacity-70"
          >
            <Icon name="Trash2" size="xs" />
          </button>
        )}
      </div>
      <span className={clsx('inline-flex w-fit items-center rounded px-1.5 py-0.5 text-[10px] font-medium', BEHAVIOR_TONE[step.behaviorKind])}>
        {BEHAVIOR_LABEL[step.behaviorKind]}
      </span>
      {step.defaultAssigneeRole && (
        <span className="truncate text-[10px] text-slate-500 dark:text-slate-400">{step.defaultAssigneeRole}</span>
      )}
      <Handle type="source" position={Position.Bottom} style={{ background: phaseColor, width: 8, height: 8 }} />
    </div>
  );
}

const NODE_TYPES = { step: StepNode };

interface SwimlaneRect {
  uuid: string;
  name: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Props {
  tree: WorkflowVersionTree;
  onChange: (next: WorkflowVersionTree) => void;
  onSelectStep: (uuid: string) => void;
  validation?: ValidationReport;
  readOnly?: boolean;
}

export function WorkflowFlowChart(props: Props) {
  return (
    <ReactFlowProvider>
      <Inner {...props} />
    </ReactFlowProvider>
  );
}

function Inner({ tree, onChange, onSelectStep, validation, readOnly = false }: Props) {
  const { fitView } = useReactFlow();
  const didInitialLayoutRef = useRef(false);

  const errorStepUuids = useMemo(
    () => new Set((validation?.errors ?? []).map(e => e.stepUuid).filter(Boolean) as string[]),
    [validation?.errors],
  );

  const handleDeleteStep = useCallback(
    (stepUuid: string) => {
      if (readOnly) return;
      onChange({
        ...tree,
        steps: tree.steps.filter(s => s.uuid !== stepUuid),
        transitions: tree.transitions.filter(t => t.fromStepUuid !== stepUuid && t.toStepUuid !== stepUuid),
        dependencies: tree.dependencies.filter(d => d.blockerStepUuid !== stepUuid && d.blockedStepUuid !== stepUuid),
      });
    },
    [readOnly, tree, onChange],
  );

  // First-time auto-layout via dagre into per-phase swimlanes (TB).
  useEffect(() => {
    if (didInitialLayoutRef.current) return;
    if (tree.steps.length === 0) { didInitialLayoutRef.current = true; return; }
    const missing = tree.steps.some(s => s.canvasX == null || s.canvasY == null);
    if (!missing) { didInitialLayoutRef.current = true; return; }

    // Group steps by phase and lay out each phase as a column.
    const orderedPhases = [...tree.phases].sort((a, b) => a.position - b.position);
    const stepsByPhase = new Map<string, WorkflowStep[]>();
    for (const phase of orderedPhases) stepsByPhase.set(phase.uuid, []);
    for (const step of tree.steps) {
      const arr = stepsByPhase.get(step.phaseUuid);
      if (arr) arr.push(step);
    }
    for (const phaseUuid of stepsByPhase.keys()) {
      stepsByPhase.get(phaseUuid)!.sort((a, b) => a.position - b.position);
    }

    const colWidth = NODE_WIDTH + SWIMLANE_PAD_X;
    const updates = new Map<string, { canvasX: number; canvasY: number }>();
    orderedPhases.forEach((phase, colIdx) => {
      const colX = colIdx * colWidth + SWIMLANE_PAD_X / 2;
      const phaseSteps = stepsByPhase.get(phase.uuid) ?? [];
      phaseSteps.forEach((step, rowIdx) => {
        updates.set(step.uuid, {
          canvasX: colX,
          canvasY: SWIMLANE_PAD_TOP + rowIdx * (NODE_HEIGHT + 24),
        });
      });
    });

    didInitialLayoutRef.current = true;
    onChange({
      ...tree,
      steps: tree.steps.map(s => {
        const u = updates.get(s.uuid);
        return u ? { ...s, ...u } : s;
      }),
    });
    setTimeout(() => fitView({ padding: 0.2, duration: 250 }), 50);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree.steps.length]);

  // Run dagre on demand if the user clicks "Auto-arrange".
  const autoArrange = useCallback(() => {
    if (readOnly || tree.steps.length === 0) return;
    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({ rankdir: 'TB', nodesep: 40, ranksep: 60 });
    tree.steps.forEach(s => g.setNode(s.uuid, { width: NODE_WIDTH, height: NODE_HEIGHT }));
    tree.transitions
      .filter(t => t.kind === WorkflowTransitionKind.Forward)
      .forEach(t => g.setEdge(t.fromStepUuid, t.toStepUuid));
    dagre.layout(g);
    onChange({
      ...tree,
      steps: tree.steps.map(s => {
        const n = g.node(s.uuid);
        return n ? { ...s, canvasX: n.x - NODE_WIDTH / 2, canvasY: n.y - NODE_HEIGHT / 2 } : s;
      }),
    });
    setTimeout(() => fitView({ padding: 0.2, duration: 250 }), 50);
  }, [readOnly, tree, onChange, fitView]);

  // Compute swimlane bounding boxes from current step positions.
  const swimlanes = useMemo<SwimlaneRect[]>(() => {
    return [...tree.phases]
      .sort((a, b) => a.position - b.position)
      .map(phase => {
        const phaseSteps = tree.steps.filter(s => s.phaseUuid === phase.uuid);
        if (phaseSteps.length === 0) {
          return { uuid: phase.uuid, name: phase.name, color: phase.color, x: 0, y: 0, width: 0, height: 0 };
        }
        const xs = phaseSteps.map(s => s.canvasX ?? 0);
        const ys = phaseSteps.map(s => s.canvasY ?? 0);
        const minX = Math.min(...xs);
        const minY = Math.min(...ys);
        const maxX = Math.max(...xs) + NODE_WIDTH;
        const maxY = Math.max(...ys) + NODE_HEIGHT;
        return {
          uuid: phase.uuid,
          name: phase.name,
          color: phase.color,
          x: minX - SWIMLANE_PAD_X / 2,
          y: minY - SWIMLANE_PAD_TOP,
          width: maxX - minX + SWIMLANE_PAD_X,
          height: maxY - minY + SWIMLANE_PAD_TOP + SWIMLANE_PAD_BOTTOM,
        };
      })
      .filter(r => r.width > 0);
  }, [tree.phases, tree.steps]);

  const phaseColorByUuid = useMemo(
    () => new Map(tree.phases.map(p => [p.uuid, p.color])),
    [tree.phases],
  );

  const nodes = useMemo<Node<StepNodeData>[]>(
    () => tree.steps.map(s => ({
      id: s.uuid,
      type: 'step',
      position: { x: s.canvasX ?? 0, y: s.canvasY ?? 0 },
      data: {
        step: s,
        phaseColor: phaseColorByUuid.get(s.phaseUuid) ?? '#6366F1',
        hasError: errorStepUuids.has(s.uuid),
        readOnly,
        onDelete: handleDeleteStep,
      },
      draggable: !readOnly,
      selectable: true,
    })),
    [tree.steps, phaseColorByUuid, errorStepUuids, readOnly, handleDeleteStep],
  );

  const edges = useMemo<Edge[]>(
    () => tree.transitions.map(t => {
      const isBounce = t.kind === WorkflowTransitionKind.Bounce;
      const isBackward = t.kind === WorkflowTransitionKind.Backward;
      return {
        id: t.uuid,
        source: t.fromStepUuid,
        target: t.toStepUuid,
        type: isBackward ? 'smoothstep' : 'default',
        animated: isBounce,
        style: isBounce
          ? { stroke: '#F59E0B', strokeDasharray: '6 4', strokeWidth: 2 }
          : isBackward
          ? { stroke: '#94A3B8', strokeDasharray: '4 2' }
          : { stroke: '#64748B', strokeWidth: 1.5 },
        markerEnd: { type: MarkerType.ArrowClosed, color: isBounce ? '#F59E0B' : isBackward ? '#94A3B8' : '#64748B' },
        label: t.label ?? undefined,
      };
    }),
    [tree.transitions],
  );

  const handleNodesChange = useCallback(
    (changes: NodeChange[]) => {
      if (readOnly) {
        // Allow selection but suppress drag/remove changes.
        const selectionOnly = changes.filter(c => c.type === 'select');
        if (selectionOnly.length === 0) return;
        return;
      }
      const updated = applyNodeChanges(changes, nodes);
      const removed = changes.filter(c => c.type === 'remove').map(c => (c as { id: string }).id);
      const movedSteps = tree.steps.flatMap(s => {
        if (removed.includes(s.uuid)) return [];
        const n = updated.find(x => x.id === s.uuid);
        return n ? [{ ...s, canvasX: n.position.x, canvasY: n.position.y }] : [s];
      });
      const transitionsAfter = removed.length
        ? tree.transitions.filter(t => !removed.includes(t.fromStepUuid) && !removed.includes(t.toStepUuid))
        : tree.transitions;
      const dependenciesAfter = removed.length
        ? tree.dependencies.filter(d => !removed.includes(d.blockerStepUuid) && !removed.includes(d.blockedStepUuid))
        : tree.dependencies;
      const movedStepsWithPhase = movedSteps.map(s => {
        if (!s) return s;
        const wasPositionChanged = changes.some(
          (c) => c.type === 'position' && (c as { id: string }).id === s.uuid,
        );
        if (!wasPositionChanged) return s;
        const cx = (s.canvasX ?? 0) + NODE_WIDTH / 2;
        const cy = (s.canvasY ?? 0) + NODE_HEIGHT / 2;
        const containingLane = swimlanes.find(
          lane => cx >= lane.x && cx <= lane.x + lane.width && cy >= lane.y && cy <= lane.y + lane.height,
        );
        if (containingLane && containingLane.uuid !== s.phaseUuid) {
          return { ...s, phaseUuid: containingLane.uuid };
        }
        return s;
      });
      onChange({ ...tree, steps: movedStepsWithPhase, transitions: transitionsAfter, dependencies: dependenciesAfter });
    },
    [readOnly, nodes, tree, onChange],
  );

  const handleEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      if (readOnly) return;
      const remaining = applyEdgeChanges(changes, edges);
      const remainingIds = new Set(remaining.map(e => e.id));
      onChange({ ...tree, transitions: tree.transitions.filter(t => remainingIds.has(t.uuid)) });
    },
    [readOnly, edges, tree, onChange],
  );

  const handleConnect = useCallback(
    (c: Connection) => {
      if (readOnly || !c.source || !c.target) return;
      const next = addEdge({ ...c, id: crypto.randomUUID() }, edges);
      const newOnes = next.filter(e => !edges.find(o => o.id === e.id));
      onChange({
        ...tree,
        transitions: [
          ...tree.transitions,
          ...newOnes.map(e => ({
            uuid: e.id,
            fromStepUuid: e.source!,
            toStepUuid: e.target!,
            kind: WorkflowTransitionKind.Forward,
            label: null,
          })),
        ],
      });
    },
    [readOnly, edges, tree, onChange],
  );

  const handleAddStep = useCallback(
    (phaseUuid: string) => {
      if (readOnly) return;
      const phaseSteps = tree.steps.filter(s => s.phaseUuid === phaseUuid);
      const baseX = phaseSteps[0]?.canvasX ?? 0;
      const lastY = Math.max(SWIMLANE_PAD_TOP - (NODE_HEIGHT + 24), ...phaseSteps.map(s => s.canvasY ?? 0));
      const newStep: WorkflowStep = {
        uuid: crypto.randomUUID(),
        phaseUuid,
        name: 'New step',
        behaviorKind: WorkflowStepBehavior.Plain,
        position: tree.steps.length,
        config: {},
        defaultEstimatedMinutes: null,
        defaultAssigneeRole: null,
        canvasX: baseX,
        canvasY: lastY + NODE_HEIGHT + 24,
      };
      onChange({ ...tree, steps: [...tree.steps, newStep] });
    },
    [readOnly, tree, onChange],
  );

  return (
    <div className="relative h-full w-full">
      {/* Toolbar */}
      <div className="absolute right-4 top-4 z-20 flex shrink-0 items-center gap-2 rounded-md border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => fitView({ padding: 0.2, duration: 250 })}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
        >
          <Icon name="Maximize2" size="xs" /> Fit
        </button>
        {!readOnly && (
          <button
            type="button"
            onClick={autoArrange}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <Icon name="LayoutGrid" size="xs" /> Auto-arrange
          </button>
        )}
      </div>

      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onConnect={handleConnect}
        onNodeClick={(_, n) => onSelectStep(n.id)}
        nodesDraggable={!readOnly}
        nodesConnectable={!readOnly}
        elementsSelectable
        fitView
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#cbd5e1" gap={20} size={1} />
        <Controls showInteractive={false} />
        <MiniMap
          nodeStrokeWidth={3}
          pannable
          zoomable
          nodeColor={(n) => phaseColorByUuid.get((n.data as StepNodeData).step.phaseUuid) ?? '#6366F1'}
          className="!bg-white dark:!bg-slate-800"
        />

        {/* Swimlane backgrounds (rendered as a single SVG behind nodes via a portal-style absolutely-positioned overlay) */}
        <SwimlaneOverlay swimlanes={swimlanes} onAddStep={readOnly ? undefined : handleAddStep} />
      </ReactFlow>
    </div>
  );
}

/**
 * Renders translucent rectangles + phase header labels behind the React Flow nodes.
 * Uses ReactFlow's viewport coordinates so the lanes pan/zoom with the canvas.
 */
function SwimlaneOverlay({
  swimlanes,
  onAddStep,
}: {
  swimlanes: SwimlaneRect[];
  onAddStep?: (phaseUuid: string) => void;
}) {
  const { getViewport } = useReactFlow();
  const viewport = getViewport();
  return (
    <div className="pointer-events-none absolute inset-0 z-0">
      <svg className="h-full w-full" style={{ overflow: 'visible' }}>
        <g transform={`translate(${viewport.x}, ${viewport.y}) scale(${viewport.zoom})`}>
          {swimlanes.map(lane => (
            <g key={lane.uuid}>
              <rect
                x={lane.x}
                y={lane.y}
                width={lane.width}
                height={lane.height}
                rx={12}
                fill={`${lane.color}10`}
                stroke={`${lane.color}40`}
                strokeDasharray="6 4"
                strokeWidth={1.5}
              />
              <foreignObject x={lane.x + 12} y={lane.y + 12} width={lane.width - 24} height={32}>
                <div
                  className="pointer-events-auto flex items-center gap-2"
                  style={{ color: lane.color }}
                >
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em]">{lane.name}</span>
                  {onAddStep && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onAddStep(lane.uuid); }}
                      className="ml-auto inline-flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-medium shadow-sm transition hover:bg-white dark:bg-slate-800/70 dark:hover:bg-slate-700"
                      style={{ color: lane.color }}
                      aria-label={`Add step to ${lane.name}`}
                    >
                      <Icon name="Plus" size="xs" /> Step
                    </button>
                  )}
                </div>
              </foreignObject>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

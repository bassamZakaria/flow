import { useEffect, useMemo, useRef } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  MarkerType,
  BaseEdge,
  getBezierPath,
  useReactFlow,
  type Node,
  type NodeProps,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import dagre from '@dagrejs/dagre';
import '@xyflow/react/dist/style.css';
import clsx from 'clsx';
import {
  WorkflowStepBehavior,
  type WorkflowVersionTree,
  type WorkflowStep,
  type WorkflowPhase,
  type ValidationReport,
} from '@/core/types/workflow';
import { Icon, type IconProps } from '@/ui/atoms/icon';
import { graphColors } from '@/ui/tokens';
import { computeOrderedSteps } from '@/core/utils/workflow-order';

const NODE_WIDTH = 220;
const NODE_HEIGHT = 92;

const BEHAVIOR_LABEL: Record<WorkflowStepBehavior, string> = {
  [WorkflowStepBehavior.Plain]: 'Step',
  [WorkflowStepBehavior.Gate]: 'Gate',
  [WorkflowStepBehavior.Terminal]: 'Final',
};

const BEHAVIOR_ICON: Record<WorkflowStepBehavior, IconProps['name']> = {
  [WorkflowStepBehavior.Plain]: 'Circle',
  [WorkflowStepBehavior.Gate]: 'Clock',
  [WorkflowStepBehavior.Terminal]: 'CheckCircle2',
};

const BEHAVIOR_TONE: Record<WorkflowStepBehavior, string> = {
  [WorkflowStepBehavior.Plain]: 'bg-slate-100 text-slate-600 dark:bg-slate-700/70 dark:text-slate-300',
  [WorkflowStepBehavior.Gate]: 'bg-slate-100/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
  [WorkflowStepBehavior.Terminal]: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
};

const EDGE_COLOR_EXPLICIT = graphColors.edgeExplicit;
const EDGE_COLOR_IMPLICIT = graphColors.edgeImplicit;

interface StepNodeData extends Record<string, unknown> {
  step: WorkflowStep;
  phase: WorkflowPhase | undefined;
  hasError: boolean;
  selected: boolean;
}

function StepNode({ data }: NodeProps<Node<StepNodeData>>) {
  const { step, phase, hasError, selected } = data;
  const phaseColor = phase?.color ?? graphColors.brandFallback;
  return (
    <div
      className={clsx(
        'relative flex w-[220px] flex-col gap-1.5 overflow-hidden rounded-xl border bg-slate-50 px-3.5 py-2.5 dark:bg-slate-900',
        'shadow-[0_1px_2px_rgba(15,23,42,0.04),0_1px_3px_rgba(15,23,42,0.06)]',
        selected && 'ring-2 ring-offset-2 ring-offset-slate-100 dark:ring-offset-slate-950',
        hasError && 'ring-2 ring-red-500',
      )}
      style={{
        borderColor: `${phaseColor}55`,
        ['--ring' as string]: `${phaseColor}66`,
      }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: `linear-gradient(180deg, ${phaseColor}1a 0%, transparent 60%)` }}
      />
      <Handle type="target" position={Position.Top} style={{ background: phaseColor, width: 8, height: 8, border: `2px solid ${graphColors.inverseStroke}` }} />

      {phase && (
        <div className="relative z-10 flex items-center gap-1.5">
          <span className="h-1 w-1 rounded-full" style={{ background: phaseColor }} aria-hidden />
          <span className="text-3xs font-bold uppercase tracking-[0.12em]" style={{ color: phaseColor }}>
            {phase.name}
          </span>
        </div>
      )}

      <div className="relative z-10 flex items-center gap-2">
        <span className="truncate text-stat font-semibold leading-tight text-slate-900 dark:text-white">
          {step.name}
        </span>
      </div>

      <div className="relative z-10 flex items-center gap-1.5">
        <span className={clsx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-2xs font-medium', BEHAVIOR_TONE[step.behaviorKind])}>
          <Icon name={BEHAVIOR_ICON[step.behaviorKind]} size="xs" />
          {BEHAVIOR_LABEL[step.behaviorKind]}
        </span>
      </div>

      <Handle type="source" position={Position.Bottom} style={{ background: phaseColor, width: 8, height: 8, border: `2px solid ${graphColors.inverseStroke}` }} />
    </div>
  );
}

interface PhaseNodeData extends Record<string, unknown> {
  phase: WorkflowPhase;
  stepCount: number;
  width: number;
  height: number;
}

function PhaseNode({ data }: NodeProps<Node<PhaseNodeData>>) {
  const { phase, stepCount, width, height } = data;
  return (
    <div
      className="relative flex flex-col rounded-2xl border-2 border-dashed"
      style={{ width, height, borderColor: `${phase.color}55`, background: `${phase.color}0d` }}
    >
      <div className="flex items-center gap-2 rounded-t-xl px-3 py-2" style={{ background: `${phase.color}1a` }}>
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: phase.color }} aria-hidden />
        <span className="text-tiny font-bold uppercase tracking-[0.12em]" style={{ color: phase.color }}>
          {phase.name}
        </span>
        <span className="text-2xs font-medium opacity-70" style={{ color: phase.color }}>
          {stepCount} step{stepCount === 1 ? '' : 's'}
        </span>
      </div>
      {stepCount === 0 && (
        <div className="flex flex-1 items-center justify-center px-4 py-4 text-center text-tiny italic" style={{ color: `${phase.color}aa` }}>
          No steps in this phase yet.
        </div>
      )}
    </div>
  );
}

const NODE_TYPES = { step: StepNode, phase: PhaseNode };

interface ViewEdgeData extends Record<string, unknown> {
  color: string;
  isDashed?: boolean;
  animated?: boolean;
}

function ViewEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, label, markerEnd }: EdgeProps<Edge<ViewEdgeData>>) {
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  const color = data?.color ?? graphColors.edgeExplicit;
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={{
          stroke: color,
          strokeWidth: 1.6,
          ...(data?.isDashed ? { strokeDasharray: '6 4' } : {}),
          ...(data?.animated ? { animation: 'dashflow 0.6s linear infinite' } : {}),
        }}
      />
      {label && (
        <foreignObject x={labelX - 30} y={labelY - 10} width={60} height={20} style={{ overflow: 'visible' }}>
          <div className="flex h-full items-center justify-center">
            <span
              className="rounded bg-slate-50 px-1.5 py-0.5 text-2xs font-semibold ring-1 ring-inset ring-slate-200 dark:bg-slate-900 dark:ring-slate-700"
              style={{ color }}
            >
              {label}
            </span>
          </div>
        </foreignObject>
      )}
    </>
  );
}

const EDGE_TYPES = { view: ViewEdge };

interface Props {
  tree: WorkflowVersionTree;
  validation?: ValidationReport;
  selectedStepUuid: string | null;
  onSelectStep: (uuid: string | null) => void;
}

export function WorkflowFlowChart(props: Props) {
  return (
    <ReactFlowProvider>
      <Inner {...props} />
    </ReactFlowProvider>
  );
}

function Inner({ tree, validation, selectedStepUuid, onSelectStep }: Props) {
  const { fitView } = useReactFlow();

  const errorStepUuids = useMemo(
    () => new Set((validation?.errors ?? []).map(e => e.stepUuid).filter(Boolean) as string[]),
    [validation?.errors],
  );

  const phaseByUuid = useMemo(() => new Map(tree.phases.map(p => [p.uuid, p])), [tree.phases]);

  // Auto-arrange every time the tree shape changes. Step positions are computed
  // by dagre and never persisted — the canvas is purely a live view.
  const { stepLayouts, phaseRects } = useMemo(() => {
    const orderedPhases = [...tree.phases].sort((a, b) => a.position - b.position);

    const PADDING_X = 32;
    const PADDING_Y_BOTTOM = 24;
    const HEADER_HEIGHT = 40;
    const HEADER_PAD = HEADER_HEIGHT + 8;
    const PHASE_GAP = 24;
    const EMPTY_PHASE_HEIGHT = 140;
    const START_X = 40;
    const START_Y = 40;

    // Per-phase dagre layout, normalized so each phase's interior starts at (0,0).
    const perPhase = orderedPhases.map(phase => {
      const steps = tree.steps.filter(s => s.phaseUuid === phase.uuid);
      if (steps.length === 0) {
        return { phase, steps, layouts: new Map<string, { x: number; y: number }>(), w: NODE_WIDTH, h: 0 };
      }
      const g = new dagre.graphlib.Graph();
      g.setDefaultEdgeLabel(() => ({}));
      g.setGraph({ rankdir: 'TB', nodesep: 50, ranksep: 80, marginx: 0, marginy: 0 });
      const stepSet = new Set(steps.map(s => s.uuid));
      steps.forEach(s => g.setNode(s.uuid, { width: NODE_WIDTH, height: NODE_HEIGHT }));
      tree.connections
        .filter(c => stepSet.has(c.fromStepUuid) && stepSet.has(c.toStepUuid))
        .forEach(c => g.setEdge(c.fromStepUuid, c.toStepUuid));
      dagre.layout(g);

      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      const raw = new Map<string, { x: number; y: number }>();
      steps.forEach(s => {
        const n = g.node(s.uuid);
        if (!n) return;
        const x = n.x - NODE_WIDTH / 2;
        const y = n.y - NODE_HEIGHT / 2;
        raw.set(s.uuid, { x, y });
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x + NODE_WIDTH);
        maxY = Math.max(maxY, y + NODE_HEIGHT);
      });
      const layouts = new Map<string, { x: number; y: number }>();
      raw.forEach((v, k) => layouts.set(k, { x: v.x - minX, y: v.y - minY }));
      return { phase, steps, layouts, w: maxX - minX, h: maxY - minY };
    });

    const innerMaxW = Math.max(NODE_WIDTH, ...perPhase.map(p => p.w));

    const stepLayouts = new Map<string, { x: number; y: number }>();
    const rects: { uuid: string; phase: WorkflowPhase; stepCount: number; x: number; y: number; width: number; height: number }[] = [];
    let cursorY = START_Y;

    perPhase.forEach(({ phase, steps, layouts, w, h }) => {
      const phaseWidth = innerMaxW + PADDING_X * 2;
      const phaseHeight = steps.length === 0 ? EMPTY_PHASE_HEIGHT : h + HEADER_PAD + PADDING_Y_BOTTOM;
      const offsetX = START_X + PADDING_X + (innerMaxW - w) / 2;
      const offsetY = cursorY + HEADER_PAD;
      steps.forEach(s => {
        const l = layouts.get(s.uuid);
        if (l) stepLayouts.set(s.uuid, { x: offsetX + l.x, y: offsetY + l.y });
      });
      rects.push({
        uuid: phase.uuid,
        phase,
        stepCount: steps.length,
        x: START_X,
        y: cursorY,
        width: phaseWidth,
        height: phaseHeight,
      });
      cursorY += phaseHeight + PHASE_GAP;
    });

    return { stepLayouts, phaseRects: rects };
  }, [tree.phases, tree.steps, tree.connections]);

  // Re-fit the view whenever the layout changes
  const layoutKey = `${tree.phases.length}:${tree.steps.length}:${tree.connections.length}`;
  const lastFitRef = useRef<string>('');
  useEffect(() => {
    if (lastFitRef.current === layoutKey) return;
    lastFitRef.current = layoutKey;
    const t = setTimeout(() => fitView({ padding: 0.2, duration: 350 }), 60);
    return () => clearTimeout(t);
  }, [layoutKey, fitView]);

  const phaseNodes = useMemo<Node<PhaseNodeData>[]>(
    () => phaseRects.map(r => ({
      id: `phase-${r.uuid}`,
      type: 'phase',
      position: { x: r.x, y: r.y },
      data: { phase: r.phase, stepCount: r.stepCount, width: r.width, height: r.height },
      draggable: false,
      selectable: false,
      zIndex: 0,
      width: r.width,
      height: r.height,
      style: { width: r.width, height: r.height, pointerEvents: 'auto' },
    })),
    [phaseRects],
  );

  const stepNodes = useMemo<Node<StepNodeData>[]>(
    () => tree.steps.map(s => {
      const layout = stepLayouts.get(s.uuid);
      return {
        id: s.uuid,
        type: 'step',
        position: { x: layout?.x ?? 0, y: layout?.y ?? 0 },
        data: {
          step: s,
          phase: phaseByUuid.get(s.phaseUuid),
          hasError: errorStepUuids.has(s.uuid),
          selected: selectedStepUuid === s.uuid,
        },
        draggable: false,
        selectable: true,
        zIndex: 1,
      };
    }),
    [tree.steps, stepLayouts, phaseByUuid, errorStepUuids, selectedStepUuid],
  );

  const nodes = useMemo<Node[]>(() => [...phaseNodes, ...stepNodes], [phaseNodes, stepNodes]);

  const edges = useMemo<Edge<ViewEdgeData>[]>(() => {
    const explicitPairKey = (from: string, to: string) => `${from}->${to}`;
    const explicitPairs = new Set(tree.connections.map(c => explicitPairKey(c.fromStepUuid, c.toStepUuid)));

    const explicitEdges: Edge<ViewEdgeData>[] = tree.connections.map(c => ({
      id: c.uuid,
      source: c.fromStepUuid,
      target: c.toStepUuid,
      type: 'view',
      markerEnd: { type: MarkerType.ArrowClosed, color: EDGE_COLOR_EXPLICIT, width: 18, height: 18 },
      label: c.label ?? undefined,
      selectable: false,
      data: { color: EDGE_COLOR_EXPLICIT, isDashed: false },
    }));

    const ordered = computeOrderedSteps(tree);
    const implicitEdges: Edge<ViewEdgeData>[] = [];
    for (let i = 0; i < ordered.length - 1; i++) {
      const from = ordered[i];
      const to = ordered[i + 1];
      if (explicitPairs.has(explicitPairKey(from.uuid, to.uuid))) continue;
      implicitEdges.push({
        id: `implicit-${from.uuid}-${to.uuid}`,
        source: from.uuid,
        target: to.uuid,
        type: 'view',
        markerEnd: { type: MarkerType.ArrowClosed, color: EDGE_COLOR_IMPLICIT, width: 18, height: 18 },
        selectable: false,
        data: { color: EDGE_COLOR_IMPLICIT, isDashed: true },
      });
    }

    return [...implicitEdges, ...explicitEdges];
  }, [tree]);

  if (tree.steps.length === 0 && tree.phases.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-100 dark:bg-slate-950">
        <div className="flex max-w-md flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-8 py-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
            <Icon name="Workflow" size="lg" className="text-slate-500 dark:text-slate-400" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Empty workflow</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Use the panel on the left to add phases and steps. The diagram will draw itself.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-slate-100 dark:bg-slate-950">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        edgesFocusable={false}
        onNodeClick={(_, n) => {
          if (n.type === 'step') onSelectStep(n.id);
        }}
        onPaneClick={() => onSelectStep(null)}
        fitView
        proOptions={{ hideAttribution: true }}
        minZoom={0.2}
        maxZoom={1.6}
      >
        <Background color={graphColors.edgeImplicit} gap={24} size={1} className="opacity-50" />
        <Controls
          showInteractive={false}
          className="!rounded-lg !border-slate-200 !bg-slate-50 !shadow-sm dark:!border-slate-700 dark:!bg-slate-900"
        />
        <MiniMap
          nodeStrokeWidth={2}
          pannable
          zoomable
          nodeColor={(n) => {
            if (n.type === 'phase') {
              const data = n.data as PhaseNodeData;
              return data.phase ? `${data.phase.color}33` : `${graphColors.edgeImplicit}33`;
            }
            const data = n.data as StepNodeData;
            return data.phase?.color ?? graphColors.brandFallback;
          }}
          nodeBorderRadius={4}
          className="!overflow-hidden !rounded-lg !border !border-slate-200 !bg-slate-50 !shadow-sm dark:!border-slate-700 dark:!bg-slate-900"
          style={{ width: 160, height: 110 }}
        />
      </ReactFlow>

      <div className="pointer-events-none absolute left-4 top-4 z-10">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-50/90 px-2.5 py-1 text-2xs font-medium text-slate-500 shadow-sm ring-1 ring-inset ring-slate-200 backdrop-blur-sm dark:bg-slate-900/90 dark:text-slate-400 dark:ring-slate-700">
          <Icon name="Eye" size="xs" /> Preview · changes are made in the panel
        </span>
      </div>
    </div>
  );
}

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
  type WorkflowPhase,
} from '@/core/types/workflow';
import { LifecycleStepStatus, type GroupedLifecycle, type TaskLifecycleStep } from '@/core/types/domain';
import { Icon } from '@/ui/atoms/icon';
import { graphColors } from '@/ui/tokens';

const NODE_W = 220;
const NODE_H = 76;

const STATUS_TONE: Record<LifecycleStepStatus, string> = {
  [LifecycleStepStatus.Todo]: 'bg-slate-50 text-slate-600 dark:bg-slate-900 dark:text-slate-400',
  [LifecycleStepStatus.Active]: 'bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300',
  [LifecycleStepStatus.Done]: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  [LifecycleStepStatus.Skipped]: 'bg-slate-50 text-slate-400 dark:bg-slate-900 dark:text-slate-500 opacity-60',
};

const STATUS_ICON: Record<LifecycleStepStatus, 'CheckCircle2' | 'Circle' | 'X'> = {
  [LifecycleStepStatus.Todo]: 'Circle',
  [LifecycleStepStatus.Active]: 'Circle',
  [LifecycleStepStatus.Done]: 'CheckCircle2',
  [LifecycleStepStatus.Skipped]: 'X',
};

const EDGE_PALETTE = {
  forward: graphColors.edgeExplicit,
  backward: graphColors.edgeBackward,
} as const;

interface StepNodeData extends Record<string, unknown> {
  step: TaskLifecycleStep;
  stepName: string;
  phase: WorkflowPhase | undefined;
  isCurrent: boolean;
  isPending: boolean;
}

function StepNode({ data }: NodeProps<Node<StepNodeData>>) {
  const { step, stepName, phase, isCurrent, isPending } = data;
  const phaseColor = phase?.color ?? graphColors.brandFallback;
  const status = step.status;
  const isDone = status === LifecycleStepStatus.Done;
  const isSkipped = status === LifecycleStepStatus.Skipped;
  return (
    <div
      data-cy={`lifecycle-canvas-step-${step.uuid}`}
      className={clsx(
        'relative flex w-[220px] flex-col gap-1 rounded-xl border bg-white px-3 py-2 shadow-sm dark:bg-slate-800',
        isCurrent
          ? 'border-brand-400 ring-2 ring-brand-300 dark:border-brand-500 dark:ring-brand-700'
          : 'border-slate-200 dark:border-slate-700',
        isSkipped && 'opacity-50',
      )}
      style={{ borderTopColor: phaseColor, borderTopWidth: 3 }}
    >
      <Handle type="target" position={Position.Top} style={{ background: phaseColor, width: 6, height: 6, border: 0 }} />
      <div className="flex items-center gap-1.5">
        <Icon
          name={STATUS_ICON[status]}
          size="xs"
          className={clsx(
            isDone && 'text-emerald-500',
            status === LifecycleStepStatus.Active && 'text-brand-500',
            status === LifecycleStepStatus.Todo && 'text-slate-300',
            isSkipped && 'text-slate-400',
          )}
        />
        <span
          className={clsx(
            'truncate text-xs font-semibold',
            isPending ? 'italic text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white',
          )}
        >
          {stepName}
        </span>
      </div>
      {phase && (
        <span className="text-2xs font-medium uppercase tracking-wide" style={{ color: phaseColor }}>
          {phase.name}
        </span>
      )}
      <div className="flex items-center gap-1">
        <span className={clsx('inline-flex items-center rounded px-1.5 py-0.5 text-2xs font-medium', STATUS_TONE[status])}>
          {status}
        </span>
        {step.timeSpentMinutes > 0 && (
          <span className="text-2xs text-slate-500 dark:text-slate-400">
            {Math.round(step.timeSpentMinutes)}m
          </span>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} style={{ background: phaseColor, width: 6, height: 6, border: 0 }} />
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
      className="rounded-2xl border-2 border-dashed"
      style={{ width, height, borderColor: `${phase.color}55`, background: `${phase.color}0d` }}
    >
      <div className="flex items-center gap-2 rounded-t-xl px-3 py-1.5" style={{ background: `${phase.color}1a` }}>
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: phase.color }} aria-hidden />
        <span className="text-2xs font-bold uppercase tracking-[0.12em]" style={{ color: phase.color }}>
          {phase.name}
        </span>
        <span className="text-2xs font-medium opacity-70" style={{ color: phase.color }}>
          {stepCount} step{stepCount === 1 ? '' : 's'}
        </span>
      </div>
    </div>
  );
}

const NODE_TYPES = { step: StepNode, phase: PhaseNode };

interface ViewEdgeData extends Record<string, unknown> {
  color: string;
  isDashed?: boolean;
  animated?: boolean;
}

function ViewEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, markerEnd }: EdgeProps<Edge<ViewEdgeData>>) {
  const [path] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  const color = data?.color ?? graphColors.edgeExplicit;
  return (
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
  );
}

const EDGE_TYPES = { view: ViewEdge };

interface Props {
  lifecycle: GroupedLifecycle;
  workflowTree: WorkflowVersionTree | undefined;
  /** Height in pixels for the canvas container. */
  height?: number;
}

export function LifecycleFlowChart(props: Props) {
  return (
    <ReactFlowProvider>
      <Inner {...props} />
    </ReactFlowProvider>
  );
}

function Inner({ lifecycle, workflowTree, height = 480 }: Props) {
  const { fitView } = useReactFlow();

  const phaseByUuid = useMemo(
    () => new Map((workflowTree?.phases ?? []).map((p) => [p.uuid, p])),
    [workflowTree?.phases],
  );

  const stepDefByUuid = useMemo(
    () => new Map((workflowTree?.steps ?? []).map((s) => [s.uuid, s])),
    [workflowTree?.steps],
  );

  // Flatten current-attempt lifecycle steps with display metadata.
  const lifecycleSteps = useMemo(
    () =>
      lifecycle.phases.flatMap((phase) =>
        phase.steps.map((step) => ({
          step,
          phaseUuid: phase.phaseUuid,
          phaseName: phase.phaseName,
          phaseColor: phase.phaseColor,
        })),
      ),
    [lifecycle.phases],
  );

  // Auto-layout via dagre (LR — phases sit beside each other left to right).
  const { stepLayouts, phaseRects } = useMemo(() => {
    if (lifecycleSteps.length === 0) {
      return { stepLayouts: new Map<string, { x: number; y: number }>(), phaseRects: [] };
    }

    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({ rankdir: 'LR', nodesep: 28, ranksep: 70, marginx: 24, marginy: 32 });

    for (const ls of lifecycleSteps) g.setNode(ls.step.uuid, { width: NODE_W, height: NODE_H });

    // Build edges from workflow connections, mapped onto lifecycle step uuids.
    if (workflowTree) {
      const stepUuidByWorkflowUuid = new Map<string, string>();
      for (const ls of lifecycleSteps) stepUuidByWorkflowUuid.set(ls.step.workflowStepUuid, ls.step.uuid);
      for (const c of workflowTree.connections) {
        const from = stepUuidByWorkflowUuid.get(c.fromStepUuid);
        const to = stepUuidByWorkflowUuid.get(c.toStepUuid);
        if (from && to) g.setEdge(from, to);
      }
    } else {
      // No workflow tree → fall back to the lifecycle's own ordering (position).
      const sorted = [...lifecycleSteps].sort((a, b) => a.step.position - b.step.position);
      for (let i = 0; i < sorted.length - 1; i++) {
        g.setEdge(sorted[i].step.uuid, sorted[i + 1].step.uuid);
      }
    }

    dagre.layout(g);

    const layouts = new Map<string, { x: number; y: number }>();
    for (const ls of lifecycleSteps) {
      const n = g.node(ls.step.uuid);
      if (n) layouts.set(ls.step.uuid, { x: n.x - NODE_W / 2, y: n.y - NODE_H / 2 });
    }

    // Build phase swimlanes around their steps.
    const PADDING_X = 24;
    const PADDING_Y_BOTTOM = 18;
    const HEADER_H = 32;
    const PHASE_GAP = 10;

    const phaseList = Array.from(
      lifecycleSteps.reduce((map, ls) => {
        if (!map.has(ls.phaseUuid)) map.set(ls.phaseUuid, ls);
        return map;
      }, new Map<string, (typeof lifecycleSteps)[number]>()).values(),
    );

    const extents = phaseList
      .map((sample) => {
        const phaseSteps = lifecycleSteps.filter((s) => s.phaseUuid === sample.phaseUuid);
        const positions = phaseSteps
          .map((ps) => layouts.get(ps.step.uuid))
          .filter((p): p is { x: number; y: number } => !!p);
        if (positions.length === 0) return null;
        return {
          phaseUuid: sample.phaseUuid,
          phaseName: sample.phaseName,
          phaseColor: sample.phaseColor,
          stepCount: phaseSteps.length,
          stepMinX: Math.min(...positions.map((p) => p.x)),
          stepMaxX: Math.max(...positions.map((p) => p.x)) + NODE_W,
          stepMinY: Math.min(...positions.map((p) => p.y)),
          stepMaxY: Math.max(...positions.map((p) => p.y)) + NODE_H,
        };
      })
      .filter((e): e is NonNullable<typeof e> => !!e)
      .sort((a, b) => a.stepMinX - b.stepMinX);

    const rects = extents.map((p, i) => {
      const prev = extents[i - 1];
      const next = extents[i + 1];
      const left = prev
        ? Math.max(p.stepMinX - PADDING_X, (prev.stepMaxX + p.stepMinX) / 2 + PHASE_GAP / 2)
        : p.stepMinX - PADDING_X;
      const right = next
        ? Math.min(p.stepMaxX + PADDING_X, (p.stepMaxX + next.stepMinX) / 2 - PHASE_GAP / 2)
        : p.stepMaxX + PADDING_X;
      const width = Math.max(NODE_W, right - left);
      const phaseDef = phaseByUuid.get(p.phaseUuid);
      const phaseShim: WorkflowPhase = phaseDef ?? {
        uuid: p.phaseUuid,
        name: p.phaseName,
        color: p.phaseColor,
        position: 0,
      };
      return {
        uuid: p.phaseUuid,
        phase: phaseShim,
        stepCount: p.stepCount,
        x: left,
        y: p.stepMinY - HEADER_H - 8,
        width,
        height: Math.max(NODE_H, p.stepMaxY - p.stepMinY + HEADER_H + 8 + PADDING_Y_BOTTOM),
      };
    });

    return { stepLayouts: layouts, phaseRects: rects };
  }, [lifecycleSteps, workflowTree, phaseByUuid]);

  const layoutKey = `${lifecycleSteps.length}:${workflowTree?.connections.length ?? 0}`;
  const lastFitRef = useRef<string>('');
  useEffect(() => {
    if (lastFitRef.current === layoutKey) return;
    lastFitRef.current = layoutKey;
    const t = setTimeout(() => fitView({ padding: 0.2, duration: 350 }), 60);
    return () => clearTimeout(t);
  }, [layoutKey, fitView]);

  const phaseNodes = useMemo<Node<PhaseNodeData>[]>(
    () =>
      phaseRects.map((r) => ({
        id: `phase-${r.uuid}`,
        type: 'phase',
        position: { x: r.x, y: r.y },
        data: { phase: r.phase, stepCount: r.stepCount, width: r.width, height: r.height },
        draggable: false,
        selectable: false,
        zIndex: 0,
        width: r.width,
        height: r.height,
        style: { width: r.width, height: r.height, pointerEvents: 'none' },
      })),
    [phaseRects],
  );

  const stepNodes = useMemo<Node<StepNodeData>[]>(
    () =>
      lifecycleSteps.map((ls) => {
        const layout = stepLayouts.get(ls.step.uuid);
        const stepDef = stepDefByUuid.get(ls.step.workflowStepUuid);
        const isPending = stepDef?.behaviorKind === WorkflowStepBehavior.Gate;
        const stepName = ls.step.workflowStepName || stepDef?.name || ls.step.workflowStepUuid;
        return {
          id: ls.step.uuid,
          type: 'step',
          position: { x: layout?.x ?? 0, y: layout?.y ?? 0 },
          data: {
            step: ls.step,
            stepName,
            phase: phaseByUuid.get(ls.phaseUuid) ?? {
              uuid: ls.phaseUuid,
              name: ls.phaseName,
              color: ls.phaseColor,
              position: 0,
            },
            isCurrent: ls.step.workflowStepUuid === lifecycle.currentStepUuid,
            isPending,
          },
          draggable: false,
          selectable: false,
          zIndex: 1,
        };
      }),
    [lifecycleSteps, stepLayouts, stepDefByUuid, phaseByUuid, lifecycle.currentStepUuid],
  );

  const nodes = useMemo<Node[]>(() => [...phaseNodes, ...stepNodes], [phaseNodes, stepNodes]);

  const edges = useMemo<Edge<ViewEdgeData>[]>(() => {
    if (!workflowTree) return [];
    const stepUuidByWorkflowUuid = new Map<string, string>();
    for (const ls of lifecycleSteps) stepUuidByWorkflowUuid.set(ls.step.workflowStepUuid, ls.step.uuid);
    const orderedUuids = new Map(
      workflowTree.steps
        .slice()
        .sort((a, b) => {
          const pi = workflowTree.phases.findIndex((p) => p.uuid === a.phaseUuid);
          const pj = workflowTree.phases.findIndex((p) => p.uuid === b.phaseUuid);
          return pi !== pj ? pi - pj : a.position - b.position;
        })
        .map((s, idx) => [s.uuid, idx]),
    );
    const out: Edge<ViewEdgeData>[] = [];
    for (const c of workflowTree.connections) {
      const source = stepUuidByWorkflowUuid.get(c.fromStepUuid);
      const target = stepUuidByWorkflowUuid.get(c.toStepUuid);
      if (!source || !target) continue;
      const fromIdx = orderedUuids.get(c.fromStepUuid) ?? 0;
      const toIdx = orderedUuids.get(c.toStepUuid) ?? 0;
      const isBackward = toIdx < fromIdx;
      const color = isBackward ? EDGE_PALETTE.backward : EDGE_PALETTE.forward;
      out.push({
        id: c.uuid,
        source,
        target,
        type: 'view',
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
        selectable: false,
        data: {
          color,
          isDashed: isBackward,
        },
      });
    }
    return out;
  }, [workflowTree, lifecycleSteps]);

  if (lifecycleSteps.length === 0) {
    return (
      <div
        className="flex w-full items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/30 dark:text-slate-400"
        style={{ height }}
      >
        No lifecycle steps yet.
      </div>
    );
  }

  return (
    <div
      className="relative w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950"
      style={{ height }}
      data-cy="lifecycle-flow-chart"
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        edgesFocusable={false}
        fitView
        proOptions={{ hideAttribution: true }}
        minZoom={0.3}
        maxZoom={1.6}
      >
        <Background color={graphColors.edgeImplicit} gap={20} size={1} className="opacity-40" />
        <Controls
          showInteractive={false}
          className="!rounded-md !border-slate-200 !bg-white !shadow-sm dark:!border-slate-700 dark:!bg-slate-900"
        />
        <MiniMap
          pannable
          zoomable
          nodeBorderRadius={4}
          nodeColor={(n) => {
            if (n.type === 'phase') {
              const data = n.data as PhaseNodeData;
              return `${data.phase.color}33`;
            }
            const data = n.data as StepNodeData;
            return data.phase?.color ?? graphColors.brandFallback;
          }}
          className="!hidden md:!block !overflow-hidden !rounded-md !border !border-slate-200 !bg-white dark:!border-slate-700 dark:!bg-slate-900"
          style={{ width: 140, height: 90 }}
        />
      </ReactFlow>
    </div>
  );
}

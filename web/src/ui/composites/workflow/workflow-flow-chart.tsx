import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  MarkerType,
  EdgeLabelRenderer,
  BaseEdge,
  getBezierPath,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  useReactFlow,
  type Node,
  type NodeProps,
  type Edge,
  type EdgeProps,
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
  type WorkflowPhase,
  type ValidationReport,
} from '@/core/types/workflow';
import { Icon, type IconProps } from '@/ui/atoms/icon';
import { PhaseManagerDialog } from './phase-manager-dialog';

const NODE_WIDTH = 220;
const NODE_HEIGHT = 92;

const BEHAVIOR_LABEL: Record<WorkflowStepBehavior, string> = {
  [WorkflowStepBehavior.Plain]: 'Step',
  [WorkflowStepBehavior.PendingGate]: 'Gate',
  [WorkflowStepBehavior.Dwell]: 'Dwell',
  [WorkflowStepBehavior.Review]: 'Review',
  [WorkflowStepBehavior.BounceCheckpoint]: 'Bounce',
  [WorkflowStepBehavior.Terminal]: 'Done',
};

const BEHAVIOR_ICON: Record<WorkflowStepBehavior, IconProps['name']> = {
  [WorkflowStepBehavior.Plain]: 'Circle',
  [WorkflowStepBehavior.PendingGate]: 'Clock',
  [WorkflowStepBehavior.Dwell]: 'Hourglass',
  [WorkflowStepBehavior.Review]: 'Eye',
  [WorkflowStepBehavior.BounceCheckpoint]: 'RotateCcw',
  [WorkflowStepBehavior.Terminal]: 'CheckCircle2',
};

const BEHAVIOR_TONE: Record<WorkflowStepBehavior, string> = {
  [WorkflowStepBehavior.Plain]: 'bg-slate-100 text-slate-600 dark:bg-slate-700/70 dark:text-slate-300',
  [WorkflowStepBehavior.PendingGate]: 'bg-slate-100/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
  [WorkflowStepBehavior.Dwell]: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  [WorkflowStepBehavior.Review]: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  [WorkflowStepBehavior.BounceCheckpoint]: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  [WorkflowStepBehavior.Terminal]: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
};

const EDGE_PALETTE = {
  forward: '#94a3b8',
  backward: '#60a5fa',
  bounce: '#f59e0b',
  conditional: '#a78bfa',
} as const;

interface StepNodeData extends Record<string, unknown> {
  step: WorkflowStep;
  phase: WorkflowPhase | undefined;
  hasError: boolean;
  readOnly: boolean;
  onDelete: (uuid: string) => void;
  onRename: (uuid: string, name: string) => void;
}

function StepNode({ data, selected }: NodeProps<Node<StepNodeData>>) {
  const { step, phase, hasError, readOnly, onDelete, onRename } = data;
  const phaseColor = phase?.color ?? '#6366F1';
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(step.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  function commit() {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== step.name) onRename(step.uuid, trimmed);
    else setDraftName(step.name);
    setEditing(false);
  }

  return (
    <div
      className={clsx(
        'group relative flex w-[220px] flex-col gap-1.5 overflow-hidden rounded-xl border bg-slate-50 px-3.5 py-2.5 transition-all duration-200 dark:bg-slate-900',
        'shadow-[0_1px_2px_rgba(15,23,42,0.04),0_1px_3px_rgba(15,23,42,0.06)]',
        'hover:-translate-y-0.5 hover:shadow-[0_4px_10px_rgba(15,23,42,0.08),0_2px_4px_rgba(15,23,42,0.06)]',
        selected && 'ring-2 ring-offset-2 ring-offset-slate-100 dark:ring-offset-slate-950',
        hasError && 'ring-2 ring-red-500',
      )}
      style={{
        borderColor: `${phaseColor}55`,
        ['--ring' as string]: `${phaseColor}66`,
      }}
      onDoubleClick={(e) => {
        if (readOnly) return;
        e.stopPropagation();
        setDraftName(step.name);
        setEditing(true);
      }}
    >
      {/* Phase-tinted overlay — separate layer so Tailwind's dark:bg-slate-900 base survives. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: `linear-gradient(180deg, ${phaseColor}1a 0%, transparent 60%)` }}
      />
      <Handle
        type="target"
        position={Position.Top}
        style={{ background: phaseColor, width: 8, height: 8, border: '2px solid #F8FAFC' }}
      />

      {/* Phase ribbon */}
      {phase && (
        <div className="relative z-10 flex items-center gap-1.5">
          <span className="h-1 w-1 rounded-full" style={{ background: phaseColor }} aria-hidden />
          <span
            className="text-[9px] font-bold uppercase tracking-[0.12em]"
            style={{ color: phaseColor }}
          >
            {phase.name}
          </span>
        </div>
      )}

      {/* Name */}
      <div className="relative z-10 flex items-center gap-2">
        {editing ? (
          <input
            ref={inputRef}
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); commit(); }
              if (e.key === 'Escape') { e.preventDefault(); setDraftName(step.name); setEditing(false); }
            }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full rounded border-0 bg-transparent p-0 text-[13px] font-semibold text-slate-900 outline-none ring-1 ring-brand-400 focus:ring-2 focus:ring-brand-500 dark:text-white"
          />
        ) : (
          <span className="truncate text-[13px] font-semibold leading-tight text-slate-900 dark:text-white">
            {step.name}
          </span>
        )}
        {!readOnly && !editing && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onDelete(step.uuid); }}
            aria-label={`Delete ${step.name}`}
            className="ml-auto rounded p-0.5 text-slate-400 opacity-0 transition-opacity duration-150 hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 dark:hover:bg-red-900/30"
          >
            <Icon name="Trash2" size="xs" />
          </button>
        )}
      </div>

      {/* Behavior + role */}
      <div className="relative z-10 flex items-center gap-1.5">
        <span className={clsx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium', BEHAVIOR_TONE[step.behaviorKind])}>
          <Icon name={BEHAVIOR_ICON[step.behaviorKind]} size="xs" />
          {BEHAVIOR_LABEL[step.behaviorKind]}
        </span>
        {step.defaultAssigneeRole && (
          <span className="truncate text-[10px] text-slate-500 dark:text-slate-400">· {step.defaultAssigneeRole}</span>
        )}
        {step.defaultEstimatedMinutes ? (
          <span className="ml-auto text-[10px] text-slate-400 dark:text-slate-500">{step.defaultEstimatedMinutes}m</span>
        ) : null}
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        style={{ background: phaseColor, width: 8, height: 8, border: '2px solid #F8FAFC' }}
      />
    </div>
  );
}

interface PhaseNodeData extends Record<string, unknown> {
  phase: WorkflowPhase;
  stepCount: number;
  width: number;
  height: number;
  readOnly: boolean;
  onAddStep: (phaseUuid: string) => void;
  onEditPhases: () => void;
}

function PhaseNode({ data }: NodeProps<Node<PhaseNodeData>>) {
  const { phase, stepCount, width, height, readOnly, onAddStep, onEditPhases } = data;
  return (
    <div
      className="relative flex flex-col rounded-2xl border-2 border-dashed transition-colors"
      style={{
        width,
        height,
        borderColor: `${phase.color}55`,
        background: `${phase.color}0d`,
      }}
    >
      <div
        className="flex items-center gap-2 rounded-t-xl px-3 py-2"
        style={{ background: `${phase.color}1a` }}
      >
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ background: phase.color }}
          aria-hidden
        />
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); if (!readOnly) onEditPhases(); }}
          disabled={readOnly}
          className="text-[11px] font-bold uppercase tracking-[0.12em] outline-none transition-opacity hover:opacity-80 disabled:cursor-default disabled:opacity-100"
          style={{ color: phase.color }}
          title={readOnly ? phase.name : `Manage "${phase.name}"`}
        >
          {phase.name}
        </button>
        <span className="text-[10px] font-medium opacity-70" style={{ color: phase.color }}>
          {stepCount} step{stepCount === 1 ? '' : 's'}
        </span>
        {!readOnly && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onAddStep(phase.uuid); }}
            aria-label={`Add step to ${phase.name}`}
            className="ml-auto inline-flex h-5 w-5 items-center justify-center rounded-md transition-colors hover:bg-white/40 dark:hover:bg-black/20"
            style={{ color: phase.color }}
            title={`Add step to ${phase.name}`}
          >
            <Icon name="Plus" size="xs" />
          </button>
        )}
      </div>
      {stepCount === 0 && (
        <div className="flex flex-1 items-center justify-center px-4 py-4 text-center text-[11px] italic" style={{ color: `${phase.color}aa` }}>
          No steps yet — click + to add one.
        </div>
      )}
    </div>
  );
}

const NODE_TYPES = { step: StepNode, phase: PhaseNode };

interface DeletableEdgeData extends Record<string, unknown> {
  color: string;
  readOnly: boolean;
  kind: WorkflowTransitionKind;
  onDelete: (uuid: string) => void;
  onChangeKind: (uuid: string, kind: WorkflowTransitionKind) => void;
  isDashed?: boolean;
  animated?: boolean;
}

const KIND_OPTIONS: Array<{ value: WorkflowTransitionKind; label: string; color: string }> = [
  { value: WorkflowTransitionKind.Forward, label: 'Forward', color: EDGE_PALETTE.forward },
  { value: WorkflowTransitionKind.Backward, label: 'Backward', color: EDGE_PALETTE.backward },
  { value: WorkflowTransitionKind.Bounce, label: 'Bounce', color: EDGE_PALETTE.bounce },
];

function DeletableEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected, label, markerEnd }: EdgeProps<Edge<DeletableEdgeData>>) {
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  const color = data?.color ?? '#94a3b8';
  const isDashed = data?.isDashed;
  const animated = data?.animated;
  const currentKind = data?.kind ?? WorkflowTransitionKind.Forward;
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={{
          stroke: color,
          strokeWidth: selected ? 2.4 : 1.6,
          ...(isDashed ? { strokeDasharray: '6 4' } : {}),
          ...(animated ? { animation: 'dashflow 0.6s linear infinite' } : {}),
        }}
      />
      <EdgeLabelRenderer>
        <div
          className="nodrag nopan absolute pointer-events-auto"
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
        >
          {selected && !data?.readOnly ? (
            <div className="flex items-center gap-0.5 rounded-full border border-slate-200 bg-slate-50 p-0.5 shadow-md dark:border-slate-700 dark:bg-slate-900">
              {KIND_OPTIONS.map((opt) => {
                const active = opt.value === currentKind;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={(e) => { e.stopPropagation(); data?.onChangeKind(id, opt.value); }}
                    title={opt.label}
                    aria-label={opt.label}
                    aria-pressed={active}
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors"
                    style={{
                      color: active ? '#fff' : opt.color,
                      background: active ? opt.color : 'transparent',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
              <span className="mx-0.5 h-3 w-px bg-slate-200 dark:bg-slate-700" aria-hidden />
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); data?.onDelete(id); }}
                aria-label="Delete connection"
                title="Delete connection"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-red-600 transition-all hover:scale-110 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30"
              >
                <Icon name="X" size="xs" />
              </button>
            </div>
          ) : label ? (
            <span
              className="rounded bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ring-slate-200 dark:bg-slate-900 dark:ring-slate-700"
              style={{ color }}
            >
              {label}
            </span>
          ) : null}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const EDGE_TYPES = { deletable: DeletableEdge };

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
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [phaseManagerOpen, setPhaseManagerOpen] = useState(false);
  const addMenuRef = useRef<HTMLDivElement>(null);

  // Click-away close for the Add menu
  useEffect(() => {
    if (!addMenuOpen) return;
    function onClick(e: MouseEvent) {
      if (addMenuRef.current && e.target instanceof globalThis.Node && !addMenuRef.current.contains(e.target)) setAddMenuOpen(false);
    }
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') setAddMenuOpen(false); }
    window.addEventListener('mousedown', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [addMenuOpen]);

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

  const handleRenameStep = useCallback(
    (stepUuid: string, name: string) => {
      if (readOnly) return;
      onChange({
        ...tree,
        steps: tree.steps.map(s => s.uuid === stepUuid ? { ...s, name } : s),
      });
    },
    [readOnly, tree, onChange],
  );

  const phaseByUuid = useMemo(
    () => new Map(tree.phases.map(p => [p.uuid, p])),
    [tree.phases],
  );

  // First-time auto-layout into per-phase columns.
  useEffect(() => {
    if (didInitialLayoutRef.current) return;
    if (tree.steps.length === 0) { didInitialLayoutRef.current = true; return; }
    const missing = tree.steps.some(s => s.canvasX == null || s.canvasY == null);
    if (!missing) { didInitialLayoutRef.current = true; return; }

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

    const colWidth = NODE_WIDTH + 80;
    const updates = new Map<string, { canvasX: number; canvasY: number }>();
    orderedPhases.forEach((phase, colIdx) => {
      const colX = colIdx * colWidth + 40;
      const phaseSteps = stepsByPhase.get(phase.uuid) ?? [];
      phaseSteps.forEach((step, rowIdx) => {
        updates.set(step.uuid, {
          canvasX: colX,
          canvasY: 40 + rowIdx * (NODE_HEIGHT + 28),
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
    setTimeout(() => fitView({ padding: 0.25, duration: 350 }), 50);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree.steps.length]);

  const autoArrange = useCallback(() => {
    if (readOnly || tree.steps.length === 0) return;
    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({ rankdir: 'TB', nodesep: 50, ranksep: 80 });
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
    setTimeout(() => fitView({ padding: 0.25, duration: 400 }), 50);
  }, [readOnly, tree, onChange, fitView]);

  // Compute phase bounding boxes from contained steps; used to render
  // phase containers behind step nodes AND to detect drag-across-phases.
  const phaseRects = useMemo(() => {
    const PADDING_X = 32;
    const PADDING_Y_BOTTOM = 24;
    const HEADER_HEIGHT = 40;
    const PLACEHOLDER_W = 280;
    const PLACEHOLDER_H = 132;
    const ordered = [...tree.phases].sort((a, b) => a.position - b.position);
    return ordered.map((phase, colIdx) => {
      const phaseSteps = tree.steps.filter(s => s.phaseUuid === phase.uuid);
      const stepCount = phaseSteps.length;
      if (stepCount === 0) {
        return {
          uuid: phase.uuid,
          phase,
          stepCount,
          x: colIdx * (PLACEHOLDER_W + 60) + 40,
          y: 40,
          width: PLACEHOLDER_W,
          height: PLACEHOLDER_H,
        };
      }
      const xs = phaseSteps.map(s => s.canvasX ?? 0);
      const ys = phaseSteps.map(s => s.canvasY ?? 0);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      const maxX = Math.max(...xs) + NODE_WIDTH;
      const maxY = Math.max(...ys) + NODE_HEIGHT;
      return {
        uuid: phase.uuid,
        phase,
        stepCount,
        x: minX - PADDING_X,
        y: minY - HEADER_HEIGHT - 8,
        width: maxX - minX + 2 * PADDING_X,
        height: maxY - minY + HEADER_HEIGHT + 8 + PADDING_Y_BOTTOM,
      };
    });
  }, [tree.phases, tree.steps]);

  const handleAddStep = useCallback(
    (phaseUuid: string) => {
      if (readOnly) return;
      const phaseSteps = tree.steps.filter(s => s.phaseUuid === phaseUuid);
      const baseX = phaseSteps[0]?.canvasX ?? (phaseRects.find(r => r.uuid === phaseUuid)?.x ?? 0) + 32;
      const lastY = Math.max(0, ...phaseSteps.map(s => s.canvasY ?? 0));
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
        canvasY: phaseSteps.length ? lastY + NODE_HEIGHT + 28 : (phaseRects.find(r => r.uuid === phaseUuid)?.y ?? 0) + 56,
      };
      onChange({ ...tree, steps: [...tree.steps, newStep] });
      setAddMenuOpen(false);
    },
    [readOnly, tree, onChange, phaseRects],
  );

  const phaseNodes = useMemo<Node<PhaseNodeData>[]>(
    () => phaseRects.map(r => ({
      id: `phase-${r.uuid}`,
      type: 'phase',
      position: { x: r.x, y: r.y },
      data: {
        phase: r.phase,
        stepCount: r.stepCount,
        width: r.width,
        height: r.height,
        readOnly,
        onAddStep: handleAddStep,
        onEditPhases: () => setPhaseManagerOpen(true),
      },
      draggable: false,
      selectable: false,
      zIndex: 0,
      width: r.width,
      height: r.height,
      style: { width: r.width, height: r.height, pointerEvents: 'auto' as const },
    })),
    [phaseRects, readOnly, handleAddStep],
  );

  const stepNodes = useMemo<Node<StepNodeData>[]>(
    () => tree.steps.map(s => ({
      id: s.uuid,
      type: 'step',
      position: { x: s.canvasX ?? 0, y: s.canvasY ?? 0 },
      data: {
        step: s,
        phase: phaseByUuid.get(s.phaseUuid),
        hasError: errorStepUuids.has(s.uuid),
        readOnly,
        onDelete: handleDeleteStep,
        onRename: handleRenameStep,
      },
      draggable: !readOnly,
      selectable: true,
      zIndex: 1,
    })),
    [tree.steps, phaseByUuid, errorStepUuids, readOnly, handleDeleteStep, handleRenameStep],
  );

  const nodes = useMemo<Node[]>(
    () => [...phaseNodes, ...stepNodes],
    [phaseNodes, stepNodes],
  );

  const handleDeleteEdge = useCallback(
    (edgeUuid: string) => {
      if (readOnly) return;
      onChange({
        ...tree,
        transitions: tree.transitions.filter(t => t.uuid !== edgeUuid),
      });
    },
    [readOnly, tree, onChange],
  );

  const handleChangeEdgeKind = useCallback(
    (edgeUuid: string, kind: WorkflowTransitionKind) => {
      if (readOnly) return;
      onChange({
        ...tree,
        transitions: tree.transitions.map(t => t.uuid === edgeUuid ? { ...t, kind } : t),
      });
    },
    [readOnly, tree, onChange],
  );

  const edges = useMemo<Edge<DeletableEdgeData>[]>(
    () => tree.transitions.map(t => {
      const isBounce = t.kind === WorkflowTransitionKind.Bounce;
      const isBackward = t.kind === WorkflowTransitionKind.Backward;
      const isConditional = t.kind === WorkflowTransitionKind.Conditional;
      const color = isBounce
        ? EDGE_PALETTE.bounce
        : isBackward
        ? EDGE_PALETTE.backward
        : isConditional
        ? EDGE_PALETTE.conditional
        : EDGE_PALETTE.forward;
      return {
        id: t.uuid,
        source: t.fromStepUuid,
        target: t.toStepUuid,
        type: 'deletable',
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 18, height: 18 },
        label: t.label ?? undefined,
        data: {
          color,
          readOnly,
          kind: t.kind,
          onDelete: handleDeleteEdge,
          onChangeKind: handleChangeEdgeKind,
          isDashed: isBounce || isBackward,
          animated: isBounce,
        },
      };
    }),
    [tree.transitions, readOnly, handleDeleteEdge, handleChangeEdgeKind],
  );

  const handleNodesChange = useCallback(
    (changes: NodeChange[]) => {
      if (readOnly) return;
      // Filter out any phase-node changes — phase containers are derived,
      // not draggable, and shouldn't appear in 'remove' either.
      const stepStableNodes = stepNodes;
      const stepChanges = changes.filter((c) => {
        const cid = (c as { id?: string }).id;
        if (!cid) return true;
        return !cid.startsWith('phase-');
      });
      const updated = applyNodeChanges(stepChanges, stepStableNodes);
      const removed = stepChanges
        .filter(c => c.type === 'remove')
        .map(c => (c as { id: string }).id);

      const movedSteps = tree.steps.flatMap(s => {
        if (removed.includes(s.uuid)) return [];
        const n = updated.find(x => x.id === s.uuid);
        if (!n) return [s];
        const next = { ...s, canvasX: n.position.x, canvasY: n.position.y };
        // Drag-to-reassign-phase: when the step's center crosses into a
        // different phase rect, switch its phaseUuid.
        const cx = next.canvasX + NODE_WIDTH / 2;
        const cy = next.canvasY + NODE_HEIGHT / 2;
        const containing = phaseRects.find(r =>
          cx >= r.x && cx <= r.x + r.width && cy >= r.y && cy <= r.y + r.height,
        );
        if (containing && containing.uuid !== next.phaseUuid) {
          next.phaseUuid = containing.uuid;
        }
        return [next];
      });

      const transitionsAfter = removed.length
        ? tree.transitions.filter(t => !removed.includes(t.fromStepUuid) && !removed.includes(t.toStepUuid))
        : tree.transitions;
      const dependenciesAfter = removed.length
        ? tree.dependencies.filter(d => !removed.includes(d.blockerStepUuid) && !removed.includes(d.blockedStepUuid))
        : tree.dependencies;
      onChange({ ...tree, steps: movedSteps, transitions: transitionsAfter, dependencies: dependenciesAfter });
    },
    [readOnly, stepNodes, tree, onChange, phaseRects],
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


  // Empty state — no steps yet
  if (tree.steps.length === 0) {
    return (
      <div className="relative flex h-full w-full items-center justify-center bg-slate-100 dark:bg-slate-950">
        <div className="flex max-w-md flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 px-8 py-10 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.06)] dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-brand-100 to-brand-50 ring-1 ring-brand-200 dark:from-brand-900/40 dark:to-brand-900/10 dark:ring-brand-800">
            <Icon name="Workflow" size="lg" className="text-brand-600 dark:text-brand-400" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Build your first step</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Drop a step into any phase. You can rename it, change its behavior, and connect it later.
            </p>
          </div>
          {!readOnly && tree.phases.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              {[...tree.phases].sort((a, b) => a.position - b.position).map(phase => (
                <button
                  key={phase.uuid}
                  type="button"
                  onClick={() => handleAddStep(phase.uuid)}
                  className="group inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition-all hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full transition-transform group-hover:scale-125"
                    style={{ background: phase.color }}
                    aria-hidden
                  />
                  {phase.name}
                </button>
              ))}
            </div>
          )}
          {!readOnly && tree.phases.length === 0 && (
            <button
              type="button"
              onClick={() => setPhaseManagerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:bg-brand-700"
            >
              <Icon name="Plus" size="xs" /> Add a phase to start
            </button>
          )}
        </div>
        {!readOnly && (
          <PhaseManagerDialog
            tree={tree}
            open={phaseManagerOpen}
            onClose={() => setPhaseManagerOpen(false)}
            onChange={onChange}
          />
        )}
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-slate-100 dark:bg-slate-950">
      {/* Toolbar dock — top-right */}
      <div className="pointer-events-none absolute right-4 top-4 z-20 flex items-center gap-2">
        {!readOnly && (
          <div ref={addMenuRef} className="pointer-events-auto relative">
            <button
              type="button"
              onClick={() => setAddMenuOpen((v) => !v)}
              className={clsx(
                'inline-flex items-center gap-1.5 rounded-lg border bg-slate-50 px-3 py-1.5 text-xs font-semibold transition-all',
                'border-slate-200 text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-100',
                'dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800',
                addMenuOpen && 'border-brand-300 ring-2 ring-brand-200 dark:border-brand-700 dark:ring-brand-900/50',
              )}
            >
              <Icon name="Plus" size="xs" /> Add step
            </button>
            {addMenuOpen && (
              <div
                role="menu"
                className="animate-in fade-in slide-in-from-top-1 absolute right-0 mt-2 min-w-[220px] overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-[0_8px_24px_rgba(15,23,42,0.12)] dark:border-slate-700 dark:bg-slate-900"
              >
                <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                  Choose a phase
                </p>
                <div className="py-1">
                  {[...tree.phases].sort((a, b) => a.position - b.position).map((phase) => {
                    const count = tree.steps.filter(s => s.phaseUuid === phase.uuid).length;
                    return (
                      <button
                        key={phase.uuid}
                        type="button"
                        role="menuitem"
                        onClick={() => handleAddStep(phase.uuid)}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: phase.color }} aria-hidden />
                        <span className="flex-1 font-medium">{phase.name}</span>
                        <span className="text-[10px] text-slate-400">{count} step{count === 1 ? '' : 's'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {!readOnly && (
          <button
            type="button"
            onClick={() => setPhaseManagerOpen(true)}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition-all hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            title="Add, edit, reorder, or delete phases"
          >
            <Icon name="Columns3" size="xs" /> Phases
          </button>
        )}
        <div className="pointer-events-auto inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <ToolbarButton onClick={() => fitView({ padding: 0.25, duration: 250 })} title="Fit view">
            <Icon name="Maximize2" size="xs" />
          </ToolbarButton>
          {!readOnly && (
            <ToolbarButton onClick={autoArrange} title="Auto-arrange (top-to-bottom)">
              <Icon name="LayoutGrid" size="xs" />
            </ToolbarButton>
          )}
        </div>
      </div>

      {!readOnly && (
        <PhaseManagerDialog
          tree={tree}
          open={phaseManagerOpen}
          onClose={() => setPhaseManagerOpen(false)}
          onChange={onChange}
        />
      )}

      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onConnect={handleConnect}
        onNodeClick={(_, n) => onSelectStep(n.id)}
        nodesDraggable={!readOnly}
        nodesConnectable={!readOnly}
        elementsSelectable
        fitView
        proOptions={{ hideAttribution: true }}
        defaultEdgeOptions={{ type: 'default' }}
      >
        <Background color="#cbd5e1" gap={24} size={1} className="opacity-50" />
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
              return data.phase ? `${data.phase.color}33` : '#cbd5e133';
            }
            const data = n.data as StepNodeData;
            return data.phase?.color ?? '#6366F1';
          }}
          nodeBorderRadius={4}
          className="!overflow-hidden !rounded-lg !border !border-slate-200 !bg-slate-50 !shadow-sm dark:!border-slate-700 dark:!bg-slate-900"
          style={{ width: 160, height: 110 }}
        />
      </ReactFlow>
    </div>
  );
}

function ToolbarButton({ children, onClick, title }: { children: React.ReactNode; onClick: () => void; title: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
    >
      {children}
    </button>
  );
}

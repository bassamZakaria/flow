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
  [WorkflowStepBehavior.Review]: 'Review',
  [WorkflowStepBehavior.BounceCheckpoint]: 'Bounce',
  [WorkflowStepBehavior.Terminal]: 'Done',
};

const BEHAVIOR_ICON: Record<WorkflowStepBehavior, IconProps['name']> = {
  [WorkflowStepBehavior.Plain]: 'Circle',
  [WorkflowStepBehavior.PendingGate]: 'Clock',
  [WorkflowStepBehavior.Review]: 'Eye',
  [WorkflowStepBehavior.BounceCheckpoint]: 'RotateCcw',
  [WorkflowStepBehavior.Terminal]: 'CheckCircle2',
};

const BEHAVIOR_TONE: Record<WorkflowStepBehavior, string> = {
  [WorkflowStepBehavior.Plain]: 'bg-slate-100 text-slate-600 dark:bg-slate-700/70 dark:text-slate-300',
  [WorkflowStepBehavior.PendingGate]: 'bg-slate-100/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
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
        'group relative flex w-[220px] flex-col gap-1.5 rounded-xl border bg-slate-50 px-3.5 py-2.5 transition-all duration-200 dark:bg-slate-900',
        'shadow-[0_1px_2px_rgba(15,23,42,0.04),0_1px_3px_rgba(15,23,42,0.06)]',
        'hover:-translate-y-0.5 hover:shadow-[0_4px_10px_rgba(15,23,42,0.08),0_2px_4px_rgba(15,23,42,0.06)]',
        selected && 'ring-2 ring-offset-2 ring-offset-slate-100 dark:ring-offset-slate-950',
        hasError && 'ring-2 ring-red-500',
      )}
      style={{
        borderColor: `${phaseColor}55`,
        ['--ring' as string]: `${phaseColor}66`,
        background: `linear-gradient(180deg, ${phaseColor}0a 0%, transparent 60%), var(--bg, #F8FAFC)`,
      }}
      onDoubleClick={(e) => {
        if (readOnly) return;
        e.stopPropagation();
        setDraftName(step.name);
        setEditing(true);
      }}
    >
      <Handle
        type="target"
        position={Position.Top}
        style={{ background: phaseColor, width: 8, height: 8, border: '2px solid #F8FAFC' }}
      />

      {/* Phase ribbon */}
      {phase && (
        <div className="flex items-center gap-1.5">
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
      <div className="flex items-center gap-2">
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
            className="w-full rounded border-0 bg-transparent p-0 text-[13px] font-semibold text-slate-900 outline-none ring-1 ring-brand-400 focus:ring-2 focus:ring-brand-500 dark:text-white"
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
      <div className="flex items-center gap-1.5">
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

const NODE_TYPES = { step: StepNode };

interface DeletableEdgeData extends Record<string, unknown> {
  color: string;
  readOnly: boolean;
  onDelete: (uuid: string) => void;
  isDashed?: boolean;
  animated?: boolean;
}

function DeletableEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected, label, markerEnd }: EdgeProps<Edge<DeletableEdgeData>>) {
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  const color = data?.color ?? '#94a3b8';
  const isDashed = data?.isDashed;
  const animated = data?.animated;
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
          <div className="flex items-center gap-1">
            {label && (
              <span
                className="rounded bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ring-slate-200 dark:bg-slate-900 dark:ring-slate-700"
                style={{ color }}
              >
                {label}
              </span>
            )}
            {selected && !data?.readOnly && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); data?.onDelete(id); }}
                aria-label="Delete connection"
                title="Delete connection"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-red-200 bg-slate-50 text-red-600 shadow-sm transition-all hover:scale-110 hover:bg-red-50 dark:border-red-900/40 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-900/30"
              >
                <Icon name="X" size="xs" />
              </button>
            )}
          </div>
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

  const nodes = useMemo<Node<StepNodeData>[]>(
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
    })),
    [tree.steps, phaseByUuid, errorStepUuids, readOnly, handleDeleteStep, handleRenameStep],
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
          onDelete: handleDeleteEdge,
          isDashed: isBounce || isBackward,
          animated: isBounce,
        },
      };
    }),
    [tree.transitions, readOnly, handleDeleteEdge],
  );

  const handleNodesChange = useCallback(
    (changes: NodeChange[]) => {
      if (readOnly) return;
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
      onChange({ ...tree, steps: movedSteps, transitions: transitionsAfter, dependencies: dependenciesAfter });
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
      const baseX = phaseSteps[0]?.canvasX ?? 40;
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
        canvasY: lastY + (phaseSteps.length ? NODE_HEIGHT + 28 : 40),
      };
      onChange({ ...tree, steps: [...tree.steps, newStep] });
      setAddMenuOpen(false);
    },
    [readOnly, tree, onChange],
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
          nodeColor={(n) => phaseByUuid.get((n.data as StepNodeData).step.phaseUuid)?.color ?? '#6366F1'}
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

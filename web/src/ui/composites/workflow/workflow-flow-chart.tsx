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
  type WorkflowPhase,
  type ValidationReport,
} from '@/core/types/workflow';
import { Icon } from '@/ui/atoms/icon';

const NODE_WIDTH = 200;
const NODE_HEIGHT = 84;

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
        'group relative flex w-[200px] flex-col gap-1 rounded-lg border-2 bg-white px-3 py-2 shadow-sm dark:bg-slate-800',
        hasError && 'ring-2 ring-red-500',
        selected && 'shadow-md',
      )}
      style={{ borderColor: phaseColor }}
      onDoubleClick={(e) => {
        if (readOnly) return;
        e.stopPropagation();
        setDraftName(step.name);
        setEditing(true);
      }}
    >
      <Handle type="target" position={Position.Top} style={{ background: phaseColor, width: 8, height: 8 }} />
      {phase && (
        <span
          className="text-[9px] font-bold uppercase tracking-[0.1em]"
          style={{ color: phaseColor }}
        >
          {phase.name}
        </span>
      )}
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
            className="w-full rounded border border-brand-300 bg-white px-1 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-brand-700 dark:bg-slate-700 dark:text-white"
          />
        ) : (
          <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">{step.name}</span>
        )}
        {!readOnly && !editing && (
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
      <div className="flex items-center gap-2">
        <span className={clsx('inline-flex w-fit items-center rounded px-1.5 py-0.5 text-[10px] font-medium', BEHAVIOR_TONE[step.behaviorKind])}>
          {BEHAVIOR_LABEL[step.behaviorKind]}
        </span>
        {step.defaultAssigneeRole && (
          <span className="truncate text-[10px] text-slate-500 dark:text-slate-400">{step.defaultAssigneeRole}</span>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} style={{ background: phaseColor, width: 8, height: 8 }} />
    </div>
  );
}

const NODE_TYPES = { step: StepNode };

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

  // First-time auto-layout into per-phase columns. Runs once when steps lack canvas positions.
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

    const colWidth = NODE_WIDTH + 64;
    const updates = new Map<string, { canvasX: number; canvasY: number }>();
    orderedPhases.forEach((phase, colIdx) => {
      const colX = colIdx * colWidth + 32;
      const phaseSteps = stepsByPhase.get(phase.uuid) ?? [];
      phaseSteps.forEach((step, rowIdx) => {
        updates.set(step.uuid, {
          canvasX: colX,
          canvasY: 32 + rowIdx * (NODE_HEIGHT + 24),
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
    [tree.steps, phaseByUuid, errorStepUuids, readOnly, handleDeleteStep],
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
      const baseX = phaseSteps[0]?.canvasX ?? 0;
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
        canvasY: lastY + NODE_HEIGHT + 24,
      };
      onChange({ ...tree, steps: [...tree.steps, newStep] });
      setAddMenuOpen(false);
    },
    [readOnly, tree, onChange],
  );

  // Empty state — no steps yet
  if (tree.steps.length === 0) {
    return (
      <div className="relative flex h-full w-full items-center justify-center">
        <div className="flex max-w-md flex-col items-center gap-4 rounded-xl border-2 border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-800">
          <div className="rounded-full bg-brand-100 p-3 dark:bg-brand-900/30">
            <Icon name="Workflow" size="xl" className="text-brand-600 dark:text-brand-400" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">No steps yet</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Add your first step to start building this workflow. Pick a phase and we&rsquo;ll drop a step on the canvas.
            </p>
          </div>
          {!readOnly && tree.phases.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {[...tree.phases].sort((a, b) => a.position - b.position).slice(0, 4).map(phase => (
                <button
                  key={phase.uuid}
                  type="button"
                  onClick={() => handleAddStep(phase.uuid)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: phase.color }} aria-hidden />
                  <Icon name="Plus" size="xs" /> {phase.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      {/* Toolbar */}
      <div className="absolute right-4 top-4 z-20 flex shrink-0 items-center gap-2">
        {!readOnly && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setAddMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <Icon name="Plus" size="xs" /> Add step
            </button>
            {addMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1 min-w-[200px] overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800"
              >
                <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                  Choose a phase
                </p>
                {[...tree.phases].sort((a, b) => a.position - b.position).map((phase) => (
                  <button
                    key={phase.uuid}
                    type="button"
                    role="menuitem"
                    onClick={() => handleAddStep(phase.uuid)}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: phase.color }} aria-hidden />
                    {phase.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-700 dark:bg-slate-800">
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
          nodeColor={(n) => phaseByUuid.get((n.data as StepNodeData).step.phaseUuid)?.color ?? '#6366F1'}
          className="!bg-white dark:!bg-slate-800"
        />
      </ReactFlow>
    </div>
  );
}

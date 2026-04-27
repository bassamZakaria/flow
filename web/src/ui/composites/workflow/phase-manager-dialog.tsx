import { useState } from 'react';
import clsx from 'clsx';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Dialog } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Input } from '@/ui/primitives/input';
import { Icon } from '@/ui/atoms/icon';
import type { WorkflowVersionTree, WorkflowPhase } from '@/core/types/workflow';

const SWATCHES = [
  '#A855F7', // purple
  '#3B82F6', // blue
  '#06B6D4', // cyan
  '#10B981', // emerald
  '#F59E0B', // amber
  '#EF4444', // red
  '#EC4899', // pink
  '#6366F1', // indigo
  '#64748B', // slate
];

interface Props {
  tree: WorkflowVersionTree;
  open: boolean;
  onClose: () => void;
  onChange: (next: WorkflowVersionTree) => void;
}

export function PhaseManagerDialog({ tree, open, onClose, onChange }: Props) {
  const [editingUuid, setEditingUuid] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftColor, setDraftColor] = useState(SWATCHES[0]);

  const ordered = [...tree.phases].sort((a, b) => a.position - b.position);

  function startCreate() {
    setEditingUuid('__new__');
    setDraftName('');
    setDraftColor(SWATCHES[ordered.length % SWATCHES.length]);
  }

  function startEdit(p: WorkflowPhase) {
    setEditingUuid(p.uuid);
    setDraftName(p.name);
    setDraftColor(p.color);
  }

  function cancelEdit() {
    setEditingUuid(null);
    setDraftName('');
  }

  function commit() {
    const name = draftName.trim();
    if (!name) return;
    if (editingUuid === '__new__') {
      const newPhase: WorkflowPhase = {
        uuid: crypto.randomUUID(),
        name,
        color: draftColor,
        position: ordered.length,
      };
      onChange({ ...tree, phases: [...tree.phases, newPhase] });
    } else if (editingUuid) {
      onChange({
        ...tree,
        phases: tree.phases.map(p =>
          p.uuid === editingUuid ? { ...p, name, color: draftColor } : p,
        ),
      });
    }
    cancelEdit();
  }

  function move(uuid: string, dir: -1 | 1) {
    const idx = ordered.findIndex(p => p.uuid === uuid);
    const swap = idx + dir;
    if (idx < 0 || swap < 0 || swap >= ordered.length) return;
    reorderTo(idx, swap);
  }

  function reorderTo(fromIdx: number, toIdx: number) {
    if (fromIdx === toIdx) return;
    const next = arrayMove(ordered, fromIdx, toIdx);
    // Re-write positions to match the new array order; merge back so
    // we don't lose phases that aren't in `ordered` (there shouldn't be any,
    // but the merge is defensive).
    const positionByUuid = new Map(next.map((p, i) => [p.uuid, i]));
    onChange({
      ...tree,
      phases: tree.phases.map(p => positionByUuid.has(p.uuid)
        ? { ...p, position: positionByUuid.get(p.uuid)! }
        : p,
      ),
    });
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const fromIdx = ordered.findIndex(p => p.uuid === active.id);
    const toIdx = ordered.findIndex(p => p.uuid === over.id);
    reorderTo(fromIdx, toIdx);
  }

  function deletePhase(p: WorkflowPhase) {
    const stepsInPhase = tree.steps.filter(s => s.phaseUuid === p.uuid);
    if (stepsInPhase.length > 0) {
      const ok = window.confirm(
        `Delete "${p.name}" and its ${stepsInPhase.length} step(s)?\nAny connections to those steps will also be removed.`,
      );
      if (!ok) return;
      const removedStepUuids = new Set(stepsInPhase.map(s => s.uuid));
      onChange({
        ...tree,
        phases: tree.phases.filter(x => x.uuid !== p.uuid),
        steps: tree.steps.filter(s => !removedStepUuids.has(s.uuid)),
        transitions: tree.transitions.filter(
          t => !removedStepUuids.has(t.fromStepUuid) && !removedStepUuids.has(t.toStepUuid),
        ),
        dependencies: tree.dependencies.filter(
          d => !removedStepUuids.has(d.blockerStepUuid) && !removedStepUuids.has(d.blockedStepUuid),
        ),
      });
    } else {
      onChange({ ...tree, phases: tree.phases.filter(x => x.uuid !== p.uuid) });
    }
    if (editingUuid === p.uuid) cancelEdit();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title="Manage phases" size="md">
      <div className="space-y-3 p-1">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={ordered.map(p => p.uuid)} strategy={verticalListSortingStrategy}>
            <ul className="space-y-1.5">
              {ordered.map((phase, idx) => {
                const stepCount = tree.steps.filter(s => s.phaseUuid === phase.uuid).length;
                const isEditing = editingUuid === phase.uuid;
                return (
                  <SortableRow
                    key={phase.uuid}
                    id={phase.uuid}
                    isEditing={isEditing}
                    disabled={isEditing}
                  >
                    {(handleProps, isDragging) => isEditing ? (
                      <PhaseEditor
                        name={draftName}
                        color={draftColor}
                        onName={setDraftName}
                        onColor={setDraftColor}
                        onCancel={cancelEdit}
                        onSave={commit}
                      />
                    ) : (
                      <div className={clsx('flex items-center gap-2 px-2 py-2 transition-opacity', isDragging && 'opacity-60')}>
                        <button
                          type="button"
                          aria-label="Drag to reorder"
                          title="Drag to reorder"
                          className="inline-flex h-6 w-5 shrink-0 cursor-grab items-center justify-center rounded text-slate-400 hover:bg-slate-200 hover:text-slate-700 active:cursor-grabbing dark:hover:bg-slate-700 dark:hover:text-white"
                          {...handleProps}
                        >
                          <Icon name="GripVertical" size="xs" />
                        </button>
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ background: phase.color }}
                          aria-hidden
                        />
                        <span className="flex-1 truncate text-sm font-medium text-slate-900 dark:text-white">
                          {phase.name}
                        </span>
                        <span className="shrink-0 text-[10px] text-slate-400 dark:text-slate-500">
                          {stepCount} step{stepCount === 1 ? '' : 's'}
                        </span>
                        <div className="flex items-center gap-0.5">
                          <IconButton
                            onClick={() => move(phase.uuid, -1)}
                            disabled={idx === 0}
                            title="Move up"
                          >
                            <Icon name="ChevronUp" size="xs" />
                          </IconButton>
                          <IconButton
                            onClick={() => move(phase.uuid, 1)}
                            disabled={idx === ordered.length - 1}
                            title="Move down"
                          >
                            <Icon name="ChevronDown" size="xs" />
                          </IconButton>
                          <IconButton onClick={() => startEdit(phase)} title="Edit">
                            <Icon name="Pencil" size="xs" />
                          </IconButton>
                          <IconButton
                            onClick={() => deletePhase(phase)}
                            title="Delete"
                            className="hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30"
                          >
                            <Icon name="Trash2" size="xs" />
                          </IconButton>
                        </div>
                      </div>
                    )}
                  </SortableRow>
                );
              })}
            </ul>
          </SortableContext>
        </DndContext>

        {editingUuid === '__new__' ? (
          <div className="rounded-lg border border-brand-200 bg-brand-50 dark:border-brand-700 dark:bg-brand-900/20">
            <PhaseEditor
              name={draftName}
              color={draftColor}
              onName={setDraftName}
              onColor={setDraftColor}
              onCancel={cancelEdit}
              onSave={commit}
              isNew
            />
          </div>
        ) : (
          <Button
            variant="secondary"
            onClick={startCreate}
            className="w-full justify-center"
          >
            <Icon name="Plus" size="xs" /> Add phase
          </Button>
        )}
      </div>
    </Dialog>
  );
}

function PhaseEditor({
  name,
  color,
  onName,
  onColor,
  onCancel,
  onSave,
  isNew = false,
}: {
  name: string;
  color: string;
  onName: (v: string) => void;
  onColor: (v: string) => void;
  onCancel: () => void;
  onSave: () => void;
  isNew?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 px-3 py-3">
      <div className="flex items-center gap-2">
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
        <Input
          value={name}
          onChange={(e) => onName(e.target.value)}
          placeholder={isNew ? 'New phase name' : 'Phase name'}
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); onSave(); }
            if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
          }}
          className="text-sm"
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {SWATCHES.map((swatch) => (
          <button
            key={swatch}
            type="button"
            onClick={() => onColor(swatch)}
            aria-label={`Pick color ${swatch}`}
            className={clsx(
              'h-5 w-5 rounded-full transition-transform',
              color === swatch && 'ring-2 ring-offset-2 ring-offset-slate-50 ring-slate-900 scale-110 dark:ring-offset-slate-900 dark:ring-white',
            )}
            style={{ background: swatch }}
          />
        ))}
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
        <Button size="sm" onClick={onSave} disabled={!name.trim()}>
          {isNew ? 'Add' : 'Save'}
        </Button>
      </div>
    </div>
  );
}

interface SortableRowProps {
  id: string;
  isEditing: boolean;
  disabled?: boolean;
  children: (
    handleProps: React.HTMLAttributes<HTMLButtonElement>,
    isDragging: boolean,
  ) => React.ReactNode;
}

function SortableRow({ id, isEditing, disabled, children }: SortableRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  return (
    <li
      ref={setNodeRef}
      style={style}
      className={clsx(
        'rounded-lg border bg-slate-50 dark:bg-slate-900',
        isDragging
          ? 'border-brand-300 shadow-lg dark:border-brand-700'
          : 'border-slate-200 dark:border-slate-700',
        isEditing && 'border-brand-300 dark:border-brand-700',
      )}
    >
      {children({ ...attributes, ...listeners } as React.HTMLAttributes<HTMLButtonElement>, isDragging)}
    </li>
  );
}

function IconButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={clsx(
        'inline-flex h-6 w-6 items-center justify-center rounded text-slate-500 transition-colors',
        'hover:bg-slate-200 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30',
        'dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white',
        props.className,
      )}
    >
      {children}
    </button>
  );
}

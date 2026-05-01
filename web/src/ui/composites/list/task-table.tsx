import { Task, User } from '@/core/types/domain';
import { Badge } from '../../primitives/badge';
import { Avatar } from '../../primitives/avatar';
import { TaskTypeIcon, taskTypeMeta } from '../shared/task-type-icon';
import {
  displayStatus,
  formatDuration,
  formatTaskNumber,
  getTaskWarnings,
  humanizeStatus,
} from '@/core/utils/formatters';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useBulkMoveTasks, useBulkRemoveTasks, useBulkUpdateTasks, useConvertToEpic, useCreateTask, useMoveTask, useSubtasks, useTasksForProject, useUpdateTask } from '@/core/hooks/use-tasks';
import { useWorkspacePermissions } from '@/core/hooks/use-permissions';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import { useAuth } from '@/core/hooks/use-auth';
import { PermissionKey } from '@/core/types/permission';
import { useUsers } from '@/core/hooks/use-users';
import { ContextMenu, ContextMenuItem } from '../shared/context-menu';
import { useToast } from '@/ui/composites/shared/toast';
import { Spinner } from '@/ui/primitives';
import { useStartTimer, useStopTimer, useRunningTimer } from '@/core/hooks/use-timer';
import { readFocusPref, usePomodoro } from '@/core/hooks/use-pomodoro';
import { DateField, dueDateTextColor, priorityIconColor } from '@/ui/composites/shared/form-fields';
import { LifecycleChip } from '../task/lifecycle-chip';
import { ConcludeDemoDialog } from '@/ui/composites/demo/conclude-demo-dialog';
import { Icon } from '@/ui/atoms';
import { DropIndicator, nestClasses } from './drop-indicator';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { DropZone } from './dnd/drop-zone';
import { groupDroppableId } from './dnd/drop-zone';
import { useListDnd } from './dnd/use-list-dnd';
import { DragOverlayRow } from './dnd/drag-overlay-row';

// ---------------------------------------------------------------------------
// Column resize hook
// ---------------------------------------------------------------------------

const DEFAULT_WIDTHS: Record<string, number> = {
  drag: 24,
  checkbox: 40,
  expand: 40,
  key: 96,
  title: 300,
  type: 96,
  status: 112,
  lifecycle: 200,
  priority: 112,
  assignee: 112,
  estimate: 96,
  tracked: 96,
  myTime: 112,
  due: 112,
};

const MIN_COL_WIDTH = 60;
const MAX_COL_WIDTH = 800;
const STORAGE_KEY = 'flow:task-table:col-widths:v1';

function loadStoredWidths(): Record<string, number> {
  if (typeof window === 'undefined') return DEFAULT_WIDTHS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WIDTHS;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return { ...DEFAULT_WIDTHS, ...parsed };
    }
  } catch {
    // ignore malformed storage
  }
  return DEFAULT_WIDTHS;
}

function useColumnResize() {
  const [widths, setWidths] = useState<Record<string, number>>(() => loadStoredWidths());
  const [draggingCol, setDraggingCol] = useState<string | null>(null);
  const dragState = useRef<{ col: string; startX: number; startW: number } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(widths));
    } catch {
      // ignore quota errors
    }
  }, [widths]);

  useEffect(() => {
    function onMouseMove(e: MouseEvent) {
      if (!dragState.current) return;
      const delta = e.clientX - dragState.current.startX;
      const newW = Math.min(MAX_COL_WIDTH, Math.max(MIN_COL_WIDTH, dragState.current.startW + delta));
      setWidths((prev) => ({ ...prev, [dragState.current!.col]: newW }));
    }
    function onMouseUp() {
      if (!dragState.current) return;
      dragState.current = null;
      setDraggingCol(null);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    }
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    return () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  function startResize(col: string, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    dragState.current = { col, startX: e.clientX, startW: widths[col] ?? DEFAULT_WIDTHS[col] ?? 100 };
    setDraggingCol(col);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }

  function resetColumn(col: string) {
    setWidths((prev) => ({ ...prev, [col]: DEFAULT_WIDTHS[col] ?? 100 }));
  }

  return { widths, startResize, resetColumn, draggingCol };
}

function ResizeHandle({
  col,
  onMouseDown,
  onDoubleClick,
  active,
}: {
  col: string;
  onMouseDown: (col: string, e: React.MouseEvent) => void;
  onDoubleClick: (col: string) => void;
  active: boolean;
}) {
  return (
    <div
      className={
        `group absolute -right-1 top-0 z-20 flex h-full w-2 cursor-col-resize items-stretch justify-center select-none ` +
        (active ? 'pointer-events-auto' : '')
      }
      onMouseDown={(e) => onMouseDown(col, e)}
      onDoubleClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onDoubleClick(col);
      }}
      onClick={(e) => e.stopPropagation()}
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${col} column`}
    >
      <span
        className={
          `block w-[2px] my-1 rounded-full transition-colors ` +
          (active
            ? 'bg-brand-500'
            : 'bg-transparent group-hover:bg-brand-400/60')
        }
      />
    </div>
  );
}

interface Props {
  tasks: Task[];
  projectKey: string;
  /** Project UUID — required for the bulk-move task picker. */
  projectUuid?: string;
  onRowClick?: (task: Task) => void;
  groupBy?: string;
  visibleColumns?: Set<string>;
  density?: 'comfortable' | 'compact';
  /**
   * If true, drag-reorder handles are shown and drop events are emitted.
   * Typically disabled when a server sort is active (e.g., sort by priority),
   * since reorder positions would be overridden on refetch.
   */
  dndEnabled?: boolean;
  /** Sibling reorder: drop the dragged task before/after the target. */
  onDropReorder?: (draggedUuid: string, targetUuid: string, where: 'before' | 'after') => void;
  /** Make the dragged task a subtask of the target. */
  onDropNest?: (draggedUuid: string, parentUuid: string) => void;
  /** Promote the dragged task to top level. */
  onDropUnparent?: (draggedUuid: string) => void;
  /** Dropped onto a group header in a grouped view → mutate the group field. */
  onDropGroup?: (draggedUuid: string, field: string, value: string) => void;
}

function getGroupKey(task: Task, field: string): string {
  switch (field) {
    case 'overallStatus':
      return task.overallStatus || 'None';
    case 'priority':
      return task.priority || 'None';
    case 'type':
      return task.type || 'None';
    case 'assignee':
      return task.assignee ? `${task.assignee.firstName} ${task.assignee.lastName}` : 'Unassigned';
    default:
      return 'None';
  }
}

/**
 * Returns the *raw* group value (as it would be sent in a PATCH body) for the
 * field/task pair. For assignee we use the UUID, not the display name.
 */
function rawGroupValue(task: Task, field: string): string {
  switch (field) {
    case 'overallStatus': return task.overallStatus ?? '';
    case 'priority': return task.priority ?? '';
    case 'type': return task.type ?? '';
    case 'assignee': return task.assignee?.uuid ?? '';
    default: return '';
  }
}

function getGroupLabel(field: string): string {
  switch (field) {
    case 'overallStatus': return 'Status';
    case 'priority': return 'Priority';
    case 'type': return 'Type';
    case 'assignee': return 'Assignee';
    default: return '';
  }
}

function buildGroups(tasks: Task[], field: string): [string, Task[]][] {
  const groups = new Map<string, Task[]>();
  for (const task of tasks) {
    const key = getGroupKey(task, field);
    const list = groups.get(key) ?? [];
    list.push(task);
    groups.set(key, list);
  }
  return Array.from(groups.entries());
}

const ALL_COLUMNS = new Set(['type', 'status', 'lifecycle', 'priority', 'assignee', 'estimate', 'tracked', 'myTime', 'due']);

const RENDER_BATCH = 50;

export function TaskTable({
  tasks,
  projectKey,
  projectUuid,
  onRowClick,
  groupBy,
  visibleColumns = ALL_COLUMNS,
  density = 'compact',
  dndEnabled = false,
  onDropReorder,
  onDropNest,
  onDropUnparent,
  onDropGroup,
}: Props) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const tableRef = useRef<HTMLDivElement>(null);
  const [renderLimit, setRenderLimit] = useState(RENDER_BATCH);
  const { widths, startResize, resetColumn, draggingCol } = useColumnResize();
  const { workspace } = useCurrentWorkspace();
  const { user: authUser } = useAuth();
  const { data: wsMembers } = useWorkspaceMembers(workspace?.uuid);
  const currentMember = wsMembers?.find((m) => m.user?.uuid === authUser?.uuid);
  const { can } = useWorkspacePermissions(workspace?.uuid, currentMember?.role);
  const canDeleteTask = can(PermissionKey.TasksDelete);

  const col = (name: string) => visibleColumns.has(name);
  const cellPy = density === 'compact' ? 'py-0.5' : 'py-1.5';
  const cellText = density === 'compact' ? 'text-xs' : 'text-sm';

  // Multi-select state
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const lastClickedRef = useRef<string | null>(null);

  // Bulk action dropdown state
  const [bulkDropdown, setBulkDropdown] = useState<'status' | 'priority' | 'assignee' | 'type' | 'move' | null>(null);
  // Candidate tasks for the bulk-move parent picker; only fetched while the
  // picker is open and a projectUuid is available.
  const { data: moveCandidatesData } = useTasksForProject(
    bulkDropdown === 'move' ? projectUuid : undefined,
    { pageSize: 100 },
  );
  const moveCandidates = (moveCandidatesData?.items ?? []).filter(
    (t) => !selected.has(t.uuid),
  );
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [concludeDemoOpen, setConcludeDemoOpen] = useState(false);

  // Context menu state
  const [contextMenu, setContextMenu] = useState<{ position: { x: number; y: number }; task: Task } | null>(null);

  // DnD — @dnd-kit. State + handlers live in useListDnd; DndContext wraps the
  // whole table below so row-level useDraggable / useDroppable hooks work.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );
  const { state: dndState, handlers: dndHandlers } = useListDnd({
    tasks,
    onDropReorder: (uuid, target, where) => onDropReorder?.(uuid, target, where),
    onDropNest: (uuid, target) => onDropNest?.(uuid, target),
    onDropGroup: onDropGroup && groupBy
      ? (uuid, value) => {
          if (value === '__unparent__') onDropUnparent?.(uuid);
          else onDropGroup(uuid, groupBy, value);
        }
      : undefined,
  });

  const dnd: DndRowProps = {
    enabled: dndEnabled,
    activeUuid: dndState.activeUuid,
    overUuid: dndState.overUuid,
    overZone: dndState.overZone,
  };

  const bulkUpdate = useBulkUpdateTasks();
  const bulkRemove = useBulkRemoveTasks();
  const bulkMove = useBulkMoveTasks();
  const updateTask = useUpdateTask();
  const createTask = useCreateTask();
  const convertToEpic = useConvertToEpic();
  const moveTask = useMoveTask();
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];
  const { success } = useToast();

  // Flat list of visible task uuids for shift+click range selection
  const flatTaskUuids = groups_memoized();
  function groups_memoized(): string[] {
    if (groupBy) {
      const groups = buildGroups(tasks, groupBy);
      return groups.flatMap(([name, groupTasks]) =>
        collapsedGroups.has(name) ? [] : groupTasks.map((t) => t.uuid),
      );
    }
    return tasks.map((t) => t.uuid);
  }

  function toggleSelect(uuid: string, shiftKey: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (shiftKey && lastClickedRef.current && lastClickedRef.current !== uuid) {
        const startIdx = flatTaskUuids.indexOf(lastClickedRef.current);
        const endIdx = flatTaskUuids.indexOf(uuid);
        if (startIdx !== -1 && endIdx !== -1) {
          const [from, to] = startIdx < endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
          for (let i = from; i <= to; i++) {
            next.add(flatTaskUuids[i]);
          }
        }
      } else {
        if (next.has(uuid)) next.delete(uuid);
        else next.add(uuid);
      }
      return next;
    });
    lastClickedRef.current = uuid;
  }

  function selectAll() {
    if (selected.size === tasks.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(tasks.map((t) => t.uuid)));
    }
  }

  function clearSelection() {
    setSelected(new Set());
    setBulkDropdown(null);
  }

  function handleBulkAction(patch: Record<string, unknown>) {
    bulkUpdate.mutate({ uuids: Array.from(selected), patch }, {
      onSuccess: () => clearSelection(),
    });
  }

  const handleContextMenu = useCallback((e: React.MouseEvent, task: Task) => {
    e.preventDefault();
    setContextMenu({ position: { x: e.clientX, y: e.clientY }, task });
  }, []);

  function buildContextMenuItems(task: Task): ContextMenuItem[] {
    const taskKey = formatTaskNumber(projectKey, task.taskNumber);
    return [
      {
        label: `Copy key (${taskKey})`,
        icon: <Icon name="ClipboardCopy" size="sm" />,
        onClick: () => { void navigator.clipboard.writeText(taskKey); success('Copied to clipboard'); },
      },
      {
        label: 'Copy link',
        icon: <Icon name="Link" size="sm" />,
        onClick: () => {
          const url = `${window.location.origin}${window.location.pathname}?task=${task.uuid}`;
          void navigator.clipboard.writeText(url);
          success('Link copied to clipboard');
        },
      },
      {
        label: 'Copy ID',
        icon: <Icon name="Hash" size="sm" />,
        onClick: () => { void navigator.clipboard.writeText(task.uuid); success('ID copied to clipboard'); },
      },
      {
        label: 'Set Status: Todo',
        divider: true,
        onClick: () => updateTask.mutate({ uuid: task.uuid, patch: { overallStatus: 'TODO' } as Parameters<typeof updateTask.mutate>[0]['patch'] }),
      },
      {
        label: 'Set Status: Active',
        onClick: () => updateTask.mutate({ uuid: task.uuid, patch: { overallStatus: 'ACTIVE' } as Parameters<typeof updateTask.mutate>[0]['patch'] }),
      },
      {
        label: 'Set Status: Done',
        onClick: () => updateTask.mutate({ uuid: task.uuid, patch: { overallStatus: 'DONE' } as Parameters<typeof updateTask.mutate>[0]['patch'] }),
      },
      {
        label: 'Set Status: Cancelled',
        onClick: () => updateTask.mutate({ uuid: task.uuid, patch: { overallStatus: 'CANCELLED' } as Parameters<typeof updateTask.mutate>[0]['patch'] }),
      },
      {
        label: 'Priority: Urgent',
        divider: true,
        onClick: () => updateTask.mutate({ uuid: task.uuid, patch: { priority: 'URGENT' } as Parameters<typeof updateTask.mutate>[0]['patch'] }),
      },
      {
        label: 'Priority: High',
        onClick: () => updateTask.mutate({ uuid: task.uuid, patch: { priority: 'HIGH' } as Parameters<typeof updateTask.mutate>[0]['patch'] }),
      },
      {
        label: 'Priority: Medium',
        onClick: () => updateTask.mutate({ uuid: task.uuid, patch: { priority: 'MEDIUM' } as Parameters<typeof updateTask.mutate>[0]['patch'] }),
      },
      {
        label: 'Priority: Low',
        onClick: () => updateTask.mutate({ uuid: task.uuid, patch: { priority: 'LOW' } as Parameters<typeof updateTask.mutate>[0]['patch'] }),
      },
      {
        label: 'Priority: None',
        onClick: () => updateTask.mutate({ uuid: task.uuid, patch: { priority: 'NONE' } as Parameters<typeof updateTask.mutate>[0]['patch'] }),
      },
      ...(task.type !== 'EPIC' ? [{
        label: 'Convert to Epic',
        divider: true,
        onClick: () => convertToEpic.mutate(task.uuid),
      }] : []),
      ...(task.parentTaskId ? [{
        label: 'Promote to top level',
        onClick: () => moveTask.mutate({ uuid: task.uuid, parentTaskUuid: null }),
      } as ContextMenuItem] : []),
      {
        label: 'Duplicate task',
        icon: <Icon name="Copy" size="sm" />,
        divider: task.type === 'EPIC',
        onClick: () => createTask.mutate({
          projectUuid: String(task.projectId),
          title: `${task.title} (copy)`,
          description: task.description ?? undefined,
          type: task.type,
        }),
      },
      {
        label: 'Delete task',
        icon: <Icon name="Trash2" size="sm" />,
        danger: true,
        divider: true,
        disabled: !canDeleteTask,
        title: !canDeleteTask ? "You don't have permission to do this." : undefined,
        onClick: () => updateTask.mutate({ uuid: task.uuid, patch: { overallStatus: 'CANCELLED' } as Parameters<typeof updateTask.mutate>[0]['patch'] }),
      },
    ];
  }

  function toggle(uuid: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(uuid)) next.delete(uuid);
      else next.add(uuid);
      return next;
    });
  }

  function toggleGroup(name: string) {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  const groups = groupBy ? buildGroups(tasks, groupBy) : null;
  const groupLabel = groupBy ? getGroupLabel(groupBy) : '';

  // Visible column count for colSpan calculations
  const visibleColCount = 5 /* drag + checkbox + expand + key + title */ + (col('type') ? 1 : 0) + (col('status') ? 1 : 0) + (col('lifecycle') ? 1 : 0) + (col('priority') ? 1 : 0) + (col('assignee') ? 1 : 0) + (col('estimate') ? 1 : 0) + (col('tracked') ? 1 : 0) + (col('myTime') ? 1 : 0) + (col('due') ? 1 : 0);

  function handleTableKeyDown(e: React.KeyboardEvent) {
    if (tasks.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedIndex((prev) => (prev + 1) % tasks.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedIndex((prev) => (prev <= 0 ? tasks.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && focusedIndex >= 0 && focusedIndex < tasks.length) {
      e.preventDefault();
      onRowClick?.(tasks[focusedIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setFocusedIndex(-1);
      tableRef.current?.blur();
    }
  }

  return (
    <div
      ref={tableRef}
      className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-brand"
      tabIndex={0}
      onKeyDown={handleTableKeyDown}
    >
      {/* Bulk Action Toolbar */}
      {selected.size > 0 && (
        <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-brand-600 bg-brand-500 px-4 py-2 text-sm text-white">
          <button
            onClick={clearSelection}
            className="rounded p-1 hover:bg-brand-600"
            aria-label="Deselect all"
          >
            <Icon name="X" size="md" />
          </button>
          <span className="font-medium">{selected.size} task{selected.size > 1 ? 's' : ''} selected</span>
          <div className="ml-auto flex items-center gap-2">
            {/* Status dropdown */}
            <div className="relative">
              <button
                onClick={() => setBulkDropdown(bulkDropdown === 'status' ? null : 'status')}
                className="rounded bg-brand-600 px-3 py-1 text-xs font-medium hover:bg-brand-700"
              >
                Set Status
              </button>
              {bulkDropdown === 'status' && (
                <div className="absolute right-0 top-full mt-1 min-w-[140px] rounded-lg border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">
                  {['TODO', 'ACTIVE', 'DONE', 'CANCELLED'].map((s) => (
                    <button
                      key={s}
                      className="block w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                      onClick={() => { handleBulkAction({ overallStatus: s }); setBulkDropdown(null); }}
                    >
                      {humanizeStatus(s)}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {/* Priority dropdown */}
            <div className="relative">
              <button
                onClick={() => setBulkDropdown(bulkDropdown === 'priority' ? null : 'priority')}
                className="rounded bg-brand-600 px-3 py-1 text-xs font-medium hover:bg-brand-700"
              >
                Set Priority
              </button>
              {bulkDropdown === 'priority' && (
                <div className="absolute right-0 top-full mt-1 min-w-[140px] rounded-lg border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">
                  {['URGENT', 'HIGH', 'MEDIUM', 'LOW', 'NONE'].map((p) => (
                    <button
                      key={p}
                      className="block w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                      onClick={() => { handleBulkAction({ priority: p }); setBulkDropdown(null); }}
                    >
                      {humanizeStatus(p)}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {/* Assignee bulk-edit removed — assignees are owned by lifecycle steps. */}
            {/* Type */}
            <div className="relative">
              <button
                data-cy="bulk-action-type"
                onClick={() => setBulkDropdown(bulkDropdown === 'type' ? null : 'type')}
                className="rounded bg-brand-600 px-3 py-1 text-xs font-medium hover:bg-brand-700"
              >
                Set Type
              </button>
              {bulkDropdown === 'type' && (
                <div className="absolute right-0 top-full mt-1 min-w-[160px] rounded-lg border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">
                  {(['EPIC', 'TASK', 'BUG'] as const).map((t) => (
                    <button
                      key={t}
                      className="block w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                      onClick={() => { handleBulkAction({ type: t }); setBulkDropdown(null); }}
                    >
                      {t.charAt(0) + t.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {/* Move / reparent */}
            {projectUuid && (
              <div className="relative">
                <button
                  data-cy="bulk-action-move"
                  onClick={() => setBulkDropdown(bulkDropdown === 'move' ? null : 'move')}
                  className="rounded bg-brand-600 px-3 py-1 text-xs font-medium hover:bg-brand-700"
                >
                  Move
                </button>
                {bulkDropdown === 'move' && (
                  <div className="absolute right-0 top-full mt-1 max-h-72 w-72 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">
                    <button
                      className="block w-full px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                      onClick={() => {
                        const uuids = Array.from(selected);
                        bulkMove.mutate({ uuids, parentTaskUuid: null });
                        setBulkDropdown(null);
                      }}
                    >
                      ← Promote to top level
                    </button>
                    <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
                    {moveCandidates.length === 0 && (
                      <p className="px-3 py-2 text-xs text-slate-400 dark:text-slate-500">No tasks to nest under.</p>
                    )}
                    {moveCandidates.slice(0, 50).map((t) => (
                      <button
                        key={t.uuid}
                        className="block w-full truncate px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                        onClick={() => {
                          const uuids = Array.from(selected);
                          bulkMove.mutate({ uuids, parentTaskUuid: t.uuid });
                          setBulkDropdown(null);
                        }}
                      >
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {formatTaskNumber(projectKey, t.taskNumber)}
                        </span>{' '}
                        {t.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {/* Conclude demo */}
            {projectUuid && (
              <button
                type="button"
                data-cy="bulk-action-conclude-demo"
                onClick={() => setConcludeDemoOpen(true)}
                className="rounded bg-slate-700 px-3 py-1 text-xs font-medium hover:bg-slate-800"
              >
                <Icon name="Calendar" size="sm" className="inline mr-1" />
                Conclude demo
              </button>
            )}
            {/* Cancel (soft cancel via overallStatus) */}
            <button
              onClick={() => handleBulkAction({ overallStatus: 'CANCELLED' })}
              className="rounded bg-slate-700 px-3 py-1 text-xs font-medium hover:bg-slate-800"
            >
              Cancel
            </button>
            {/* Delete */}
            <button
              data-cy="bulk-action-delete"
              onClick={() => setConfirmBulkDelete(true)}
              className="rounded bg-red-600 px-3 py-1 text-xs font-medium hover:bg-red-700"
            >
              <Icon name="Trash2" size="sm" className="inline mr-1" />
              Delete
            </button>
          </div>
        </div>
      )}

      {confirmBulkDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Delete {selected.size} task{selected.size === 1 ? '' : 's'}?</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              This removes the tasks from all views. Subtasks will remain but lose their parent.
            </p>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                onClick={() => setConfirmBulkDelete(false)}
                className="inline-flex h-7 items-center rounded px-2.5 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const uuids = Array.from(selected);
                  setConfirmBulkDelete(false);
                  await bulkRemove.mutateAsync(uuids);
                  clearSelection();
                }}
                disabled={bulkRemove.isPending}
                className="inline-flex h-7 items-center gap-1 rounded bg-red-600 px-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                <Icon name="Trash2" size={12} /> Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={dndHandlers.onDragStart}
        onDragOver={dndHandlers.onDragOver}
        onDragEnd={dndHandlers.onDragEnd}
        onDragCancel={dndHandlers.onDragCancel}
      >
      <table className="w-full text-left text-sm" style={{ tableLayout: 'fixed' }}>
        <colgroup>
          <col style={{ width: widths.drag }} />
          <col style={{ width: widths.checkbox }} />
          <col style={{ width: widths.expand }} />
          <col style={{ width: widths.key }} />
          <col style={{ width: widths.title }} />
          {col('type') && <col style={{ width: widths.type }} />}
          {col('status') && <col style={{ width: widths.status }} />}
          {col('lifecycle') && <col style={{ width: widths.lifecycle }} />}
          {col('priority') && <col style={{ width: widths.priority }} />}
          {col('assignee') && <col style={{ width: widths.assignee }} />}
          {col('estimate') && <col style={{ width: widths.estimate }} />}
          {col('tracked') && <col style={{ width: widths.tracked }} />}
          {col('myTime') && <col style={{ width: widths.myTime }} />}
          {col('due') && <col style={{ width: widths.due }} />}
        </colgroup>
        <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 shadow-[inset_0_-1px_0_theme(colors.slate.200)] dark:bg-slate-900 dark:text-slate-400 dark:shadow-[inset_0_-1px_0_theme(colors.slate.700)]">
          <tr>
            <th className={`px-1 ${cellPy}`} aria-label="Drag" />
            <th className={`px-3 ${cellPy}`}>
              <input
                type="checkbox"
                checked={tasks.length > 0 && selected.size === tasks.length}
                onChange={selectAll}
                className="h-4 w-4 rounded border-slate-300 text-brand-500 focus:ring-brand dark:border-slate-600"
                aria-label="Select all tasks"
              />
            </th>
            <th className={`px-3 ${cellPy}`}></th>
            <th className={`relative px-3 ${cellPy}`}>Key<ResizeHandle col="key" onMouseDown={startResize} onDoubleClick={resetColumn} active={draggingCol === 'key'} /></th>
            <th className={`relative px-3 ${cellPy}`}>Title<ResizeHandle col="title" onMouseDown={startResize} onDoubleClick={resetColumn} active={draggingCol === 'title'} /></th>
            {col('type') && <th className={`relative px-3 ${cellPy}`}>Type<ResizeHandle col="type" onMouseDown={startResize} onDoubleClick={resetColumn} active={draggingCol === 'type'} /></th>}
            {col('status') && <th className={`relative px-3 ${cellPy}`}>Status<ResizeHandle col="status" onMouseDown={startResize} onDoubleClick={resetColumn} active={draggingCol === 'status'} /></th>}
            {col('lifecycle') && <th className={`relative px-3 ${cellPy}`}>Lifecycle<ResizeHandle col="lifecycle" onMouseDown={startResize} onDoubleClick={resetColumn} active={draggingCol === 'lifecycle'} /></th>}
            {col('priority') && <th className={`relative px-3 ${cellPy}`}>Priority<ResizeHandle col="priority" onMouseDown={startResize} onDoubleClick={resetColumn} active={draggingCol === 'priority'} /></th>}
            {col('assignee') && <th className={`relative px-3 ${cellPy}`}>Assignee<ResizeHandle col="assignee" onMouseDown={startResize} onDoubleClick={resetColumn} active={draggingCol === 'assignee'} /></th>}
            {col('estimate') && <th className={`relative px-3 ${cellPy}`}>Est.<ResizeHandle col="estimate" onMouseDown={startResize} onDoubleClick={resetColumn} active={draggingCol === 'estimate'} /></th>}
            {col('tracked') && <th className={`relative px-3 ${cellPy}`}>Tracked<ResizeHandle col="tracked" onMouseDown={startResize} onDoubleClick={resetColumn} active={draggingCol === 'tracked'} /></th>}
            {col('myTime') && <th className={`relative px-3 ${cellPy}`}>My time<ResizeHandle col="myTime" onMouseDown={startResize} onDoubleClick={resetColumn} active={draggingCol === 'myTime'} /></th>}
            {col('due') && <th className={`relative px-3 ${cellPy}`}>Due<ResizeHandle col="due" onMouseDown={startResize} onDoubleClick={resetColumn} active={draggingCol === 'due'} /></th>}
          </tr>
        </thead>
        <tbody>
          {groups ? (
            groups.map(([groupName, groupTasks]) => {
              const rawValue = groupTasks[0] ? rawGroupValue(groupTasks[0], groupBy!) : '';
              return (
                <GroupSection
                  key={groupName}
                  label={groupLabel}
                  groupBy={groupBy!}
                  groupName={groupName}
                  groupValue={rawValue}
                  tasks={groupTasks}
                  collapsed={collapsedGroups.has(groupName)}
                  onToggleGroup={() => toggleGroup(groupName)}
                  isDragActive={!!dndState.activeUuid && !!onDropGroup}
                  isDropTarget={dndState.overGroupValue === rawValue}
                  projectUuid={projectUuid}
                  projectKey={projectKey}
                  expanded={expanded}
                  onToggleExpand={toggle}
                  onRowClick={onRowClick}
                  selected={selected}
                  onToggleSelect={toggleSelect}
                  onContextMenu={handleContextMenu}
                  visibleColumns={visibleColumns}
                  density={density}
                  colCount={visibleColCount}
                  dnd={dndEnabled ? dnd : undefined}
                />
              );
            })
          ) : (
            tasks.slice(0, renderLimit).map((task) => (
              <TaskRow
                key={task.uuid}
                task={task}
                projectKey={projectKey}
                expanded={expanded}
                onToggleExpand={toggle}
                onRowClick={onRowClick}
                selected={selected}
                onToggleSelect={toggleSelect}
                onContextMenu={handleContextMenu}
                visibleColumns={visibleColumns}
                density={density}
                colCount={visibleColCount}
                dnd={dndEnabled ? dnd : undefined}
              />
            ))
          )}
          {!groups && tasks.length > renderLimit && (
            <tr>
              <td colSpan={visibleColCount} className="px-6 py-3 text-center">
                <button
                  onClick={() => setRenderLimit((l) => l + RENDER_BATCH)}
                  className="rounded-md bg-slate-100 px-4 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600"
                >
                  Show {Math.min(RENDER_BATCH, tasks.length - renderLimit)} more tasks ({tasks.length - renderLimit} remaining)
                </button>
              </td>
            </tr>
          )}
          {!groups && projectUuid && (
            <FlatAddTaskRow projectUuid={projectUuid} colCount={visibleColCount} />
          )}
          {tasks.length === 0 && !projectUuid && (
            <tr>
              <td colSpan={visibleColCount} className="px-6 py-10 text-center text-sm text-slate-500">
                No tasks yet
              </td>
            </tr>
          )}
          {dndEnabled && dndState.activeUuid && onDropUnparent && (
            <UnparentDropRow
              colCount={visibleColCount}
              isOver={dndState.overGroupValue === '__unparent__'}
            />
          )}
        </tbody>
      </table>
      <DragOverlay dropAnimation={null}>
        {dndState.activeTask ? (
          <DragOverlayRow task={dndState.activeTask} projectKey={projectKey} />
        ) : null}
      </DragOverlay>
      </DndContext>

      {/* Context Menu */}
      {contextMenu && (
        <ContextMenu
          items={buildContextMenuItems(contextMenu.task)}
          position={contextMenu.position}
          onClose={() => setContextMenu(null)}
        />
      )}

      <ConcludeDemoDialog
        open={concludeDemoOpen}
        onOpenChange={(next) => {
          setConcludeDemoOpen(next);
          if (!next) clearSelection();
        }}
        initialProjectUuid={projectUuid ?? null}
        initialTaskUuids={Array.from(selected)}
      />
    </div>
  );
}

function FlatAddTaskRow({ projectUuid, colCount }: { projectUuid: string; colCount: number }) {
  const createTask = useCreateTask();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const submit = () => {
    if (!title.trim()) {
      setOpen(false);
      setTitle('');
      return;
    }
    createTask.mutate({ projectUuid, title: title.trim(), type: 'TASK' } as Parameters<typeof createTask.mutate>[0]);
    setTitle('');
  };
  return (
    <tr
      className="group border-t border-slate-200 bg-slate-50/40 hover:bg-brand-50/40 dark:border-slate-700 dark:bg-slate-800/30 dark:hover:bg-brand-500/10"
      onClick={() => !open && setOpen(true)}
    >
      <td colSpan={colCount} className="cursor-text px-3 py-2">
        {open ? (
          <input
            autoFocus
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); submit(); }
              else if (e.key === 'Escape') { setOpen(false); setTitle(''); }
            }}
            onBlur={() => { if (!title.trim()) setOpen(false); else submit(); }}
            placeholder="Add task title — Enter to save, Esc to cancel"
            className="w-full bg-transparent px-1 py-0.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
            data-cy="flat-add-input"
          />
        ) : (
          <span
            className="flex items-center gap-2 text-xs text-slate-500 group-hover:text-slate-700 dark:text-slate-400 dark:group-hover:text-slate-200"
            data-cy="flat-add-button"
          >
            <Icon name="Plus" size="sm" className="text-brand-500" />
            <span>Add task</span>
          </span>
        )}
      </td>
    </tr>
  );
}

function groupAccentColor(groupBy: string, value: string): string {
  if (groupBy === 'overallStatus') {
    if (value === 'DONE') return 'bg-emerald-500';
    if (value === 'ACTIVE') return 'bg-blue-500';
    if (value === 'CANCELLED') return 'bg-slate-400';
    return 'bg-amber-500';
  }
  if (groupBy === 'priority') {
    if (value === 'URGENT') return 'bg-red-500';
    if (value === 'HIGH') return 'bg-orange-500';
    if (value === 'MEDIUM') return 'bg-amber-500';
    if (value === 'LOW') return 'bg-blue-400';
    return 'bg-slate-400';
  }
  return 'bg-slate-400';
}

function formatMinutesShort(min: number): string {
  if (!min) return '0h';
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function GroupSection({
  label,
  groupBy,
  groupName,
  groupValue,
  tasks,
  collapsed,
  onToggleGroup,
  isDragActive,
  isDropTarget,
  projectUuid,
  ...shared
}: {
  label: string;
  groupBy: string;
  groupName: string;
  groupValue: string;
  tasks: Task[];
  collapsed: boolean;
  onToggleGroup: () => void;
  isDragActive?: boolean;
  isDropTarget?: boolean;
  projectUuid?: string;
} & SharedRowProps) {
  const [groupLimit, setGroupLimit] = useState(RENDER_BATCH);
  const visible = tasks.slice(0, groupLimit);
  const hasMore = tasks.length > groupLimit;
  const { setNodeRef, isOver } = useDroppable({
    id: groupDroppableId(groupValue),
    disabled: !isDragActive,
  });
  const highlight = isDragActive && (isOver || isDropTarget);
  const sumEstimateMin = tasks.reduce((s, t) => s + (t.estimatedTotalMinutes ?? 0), 0);
  const accent = groupAccentColor(groupBy, groupValue);

  // Inline add-task row (ClickUp-style "+ Add Task" persistent at the bottom of the group)
  const createTask = useCreateTask();
  const [addOpen, setAddOpen] = useState(false);
  const [addTitle, setAddTitle] = useState('');
  const submitAdd = () => {
    if (!projectUuid || !addTitle.trim()) {
      setAddOpen(false);
      setAddTitle('');
      return;
    }
    const patch: Record<string, unknown> = { projectUuid, title: addTitle.trim(), type: 'TASK' };
    if (groupBy === 'overallStatus') patch.overallStatus = groupValue;
    else if (groupBy === 'priority') patch.priority = groupValue;
    else if (groupBy === 'type') patch.type = groupValue;
    createTask.mutate(patch as Parameters<typeof createTask.mutate>[0]);
    setAddTitle('');
    // keep open for rapid entry, like ClickUp
  };

  return (
    <>
      <tr
        ref={setNodeRef}
        className={`sticky top-7 z-10 cursor-pointer border-t border-slate-200 bg-slate-100 dark:border-slate-600 dark:bg-slate-800 ${
          highlight ? 'ring-2 ring-inset ring-brand-400' : ''
        }`}
        onClick={onToggleGroup}
      >
        <td colSpan={shared.colCount} className="px-3 py-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            {collapsed ? <Icon name="ChevronRight" size={13} /> : <Icon name="ChevronDown" size={13} />}
            <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${accent}`} aria-hidden />
            <span className="uppercase tracking-wide">{humanizeStatus(groupName)}</span>
            <span className="font-normal text-slate-500 dark:text-slate-400">{tasks.length}</span>
            {sumEstimateMin > 0 && (
              <span className="ml-auto font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400" title="Sum of estimates">
                {formatMinutesShort(sumEstimateMin)}
              </span>
            )}
          </div>
        </td>
      </tr>
      {!collapsed && visible.map((task) => (
        <TaskRow key={task.uuid} task={task} {...shared} />
      ))}
      {!collapsed && hasMore && (
        <tr>
          <td colSpan={shared.colCount} className="px-3 py-1.5 text-center">
            <button
              onClick={(e) => { e.stopPropagation(); setGroupLimit((l) => l + RENDER_BATCH); }}
              className="rounded-md bg-slate-100 px-3 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600"
            >
              Show {Math.min(RENDER_BATCH, tasks.length - groupLimit)} more ({tasks.length - groupLimit} remaining)
            </button>
          </td>
        </tr>
      )}
      {!collapsed && projectUuid && (
        <tr
          className="group border-t border-slate-200 bg-slate-50/40 hover:bg-brand-50/40 dark:border-slate-700 dark:bg-slate-800/30 dark:hover:bg-brand-500/10"
          onClick={() => !addOpen && setAddOpen(true)}
        >
          <td colSpan={shared.colCount} className="cursor-text px-3 py-2">
            {addOpen ? (
              <input
                autoFocus
                type="text"
                value={addTitle}
                onChange={(e) => setAddTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); submitAdd(); }
                  else if (e.key === 'Escape') { setAddOpen(false); setAddTitle(''); }
                }}
                onBlur={() => { if (!addTitle.trim()) setAddOpen(false); else submitAdd(); }}
                placeholder={`Add task to ${humanizeStatus(groupName)} — Enter to save, Esc to cancel`}
                className="w-full bg-transparent px-1 py-0.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
                data-cy={`group-add-input-${groupValue}`}
              />
            ) : (
              <span
                className="flex items-center gap-2 text-xs text-slate-500 group-hover:text-slate-700 dark:text-slate-400 dark:group-hover:text-slate-200"
                data-cy={`group-add-button-${groupValue}`}
              >
                <Icon name="Plus" size="sm" className="text-brand-500" />
                <span>Add task</span>
              </span>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

interface SharedRowProps {
  projectKey: string;
  expanded: Set<string>;
  onToggleExpand: (uuid: string) => void;
  onRowClick?: (task: Task) => void;
  selected: Set<string>;
  onToggleSelect: (uuid: string, shiftKey: boolean) => void;
  onContextMenu: (e: React.MouseEvent, task: Task) => void;
  visibleColumns: Set<string>;
  density: 'comfortable' | 'compact';
  colCount: number;
  dnd?: DndRowProps;
}

interface DndRowProps {
  enabled: boolean;
  activeUuid: string | null;
  overUuid: string | null;
  overZone: DropZone | null;
}

function TaskRow({
  task,
  depth = 0,
  ...shared
}: { task: Task; depth?: number } & SharedRowProps) {
  const {
    projectKey,
    expanded,
    onToggleExpand,
    onRowClick,
    selected,
    onToggleSelect,
    onContextMenu,
    visibleColumns,
    density,
    colCount,
  } = shared;
  const isExpanded = expanded.has(task.uuid);
  const isSelected = selected.has(task.uuid);
  const hasSubtasks = (task.subtaskCount ?? 0) > 0;
  const canExpand = hasSubtasks;
  const { data: subtasks } = useSubtasks(isExpanded && hasSubtasks ? task.uuid : undefined);
  const updateTask = useUpdateTask();
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];

  const vc = (name: string) => visibleColumns.has(name);
  const cp = density === 'compact' ? 'py-0.5' : 'py-1.5';

  // Inline editing state
  const [editingField, setEditingField] = useState<'status' | 'priority' | 'assignee' | 'dueDate' | null>(null);
  const [titleEditing, setTitleEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState(task.title);
  const commitTitle = () => {
    const next = titleDraft.trim();
    setTitleEditing(false);
    if (!next || next === task.title) {
      setTitleDraft(task.title);
      return;
    }
    updateTask.mutate({ uuid: task.uuid, patch: { title: next } as Parameters<typeof updateTask.mutate>[0]['patch'] });
  };
  // Field last edited — used to render a pending spinner next to that cell until the mutation settles.
  const [pendingField, setPendingField] = useState<'status' | 'priority' | 'assignee' | 'dueDate' | null>(null);

  const isRowPending =
    updateTask.isPending &&
    (updateTask.variables as { uuid?: string } | undefined)?.uuid === task.uuid;

  useEffect(() => {
    if (!isRowPending && pendingField) {
      setPendingField(null);
    }
  }, [isRowPending, pendingField]);

  function handleInlineChange(field: string, value: string | null) {
    const patch: Record<string, unknown> = {};
    let marker: typeof pendingField = null;
    if (field === 'overallStatus') { patch.overallStatus = value; marker = 'status'; }
    else if (field === 'priority') { patch.priority = value; marker = 'priority'; }
    else if (field === 'assigneeUuid') { patch.assigneeUuid = value || null; marker = 'assignee'; }
    else if (field === 'dueDate') { patch.dueDate = value || null; marker = 'dueDate'; }
    setPendingField(marker);
    updateTask.mutate({ uuid: task.uuid, patch: patch as Parameters<typeof updateTask.mutate>[0]['patch'] });
    setEditingField(null);
  }

  const showSpinnerFor = (field: 'status' | 'priority' | 'assignee' | 'dueDate') =>
    isRowPending && pendingField === field;

  const indentPx = depth * 24;
  const dnd = shared.dnd;
  const dndEnabled = !!dnd?.enabled;
  const {
    attributes: dragAttributes,
    listeners: dragListeners,
    setNodeRef: setDragRef,
  } = useDraggable({ id: task.uuid, disabled: !dndEnabled });
  const { setNodeRef: setDropRef } = useDroppable({
    id: task.uuid,
    disabled: !dndEnabled || dnd?.activeUuid === task.uuid,
  });
  const isDragging = dnd?.activeUuid === task.uuid;
  const isHover = dnd?.overUuid === task.uuid;
  const zone: DropZone | null = isHover ? (dnd?.overZone ?? null) : null;
  const setRowRef = (el: HTMLTableRowElement | null) => {
    setDragRef(el);
    setDropRef(el);
  };

  return (
    <>
      {isHover && zone === 'before' && (
        <DropIndicator zone="before" indentPx={indentPx} colCount={colCount} />
      )}
      <tr
        ref={setRowRef}
        className={`group cursor-pointer border-b border-slate-100 transition-colors hover:bg-brand-50/30 dark:border-slate-800 dark:hover:bg-brand-500/5 ${isSelected ? 'bg-brand-50/60 dark:bg-brand-500/10' : ''} ${nestClasses(zone === 'nest')} ${isDragging ? 'opacity-40' : ''}`}
        onClick={() => onRowClick?.(task)}
        onContextMenu={(e) => onContextMenu(e, task)}
      >
        {/* Drag handle column — listeners bound here so only the grip initiates drag. */}
        <td className={`w-6 px-1 ${cp} text-slate-300 dark:text-slate-600`} onClick={(e) => e.stopPropagation()}>
          {dndEnabled ? (
            <button
              type="button"
              {...dragAttributes}
              {...dragListeners}
              onClick={(e) => e.stopPropagation()}
              className="flex h-5 w-5 items-center justify-center rounded text-slate-400 opacity-0 transition-opacity cursor-grab active:cursor-grabbing group-hover:opacity-100 hover:bg-slate-100 focus:outline-none focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-brand-400 dark:text-slate-500 dark:hover:bg-slate-700"
              aria-label={`Drag to reorder ${task.title}`}
            >
              <Icon name="GripVertical" size={12} />
            </button>
          ) : null}
        </td>
        {/* Checkbox column — hidden until row hover OR when any task is selected */}
        <td className={`px-3 ${cp}`} onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={isSelected}
            onChange={(e) => {
              e.stopPropagation();
              onToggleSelect(task.uuid, e.nativeEvent instanceof MouseEvent ? e.nativeEvent.shiftKey : false);
            }}
            onClick={(e) => e.stopPropagation()}
            className={`h-4 w-4 rounded border-slate-300 text-brand-500 transition-opacity focus:ring-brand focus-visible:opacity-100 dark:border-slate-600 ${
              isSelected || selected.size > 0 ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
            aria-label={`Select ${task.title}`}
          />
        </td>
        <td className={`px-3 ${cp}`}>
          <div style={indentPx ? { paddingLeft: indentPx } : undefined} className="flex items-center">
            {canExpand ? (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpand(task.uuid);
                }}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-brand"
                aria-expanded={isExpanded}
                aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${task.title}`}
              >
                {isExpanded ? <Icon name="ChevronDown" size="sm" /> : <Icon name="ChevronRight" size="sm" />}
              </button>
            ) : (
              <span className="inline-block h-6 w-6" aria-hidden />
            )}
          </div>
        </td>
        <td className={`px-3 ${cp} font-mono text-xs text-slate-600 dark:text-slate-400`}>
          {formatTaskNumber(projectKey, task.taskNumber)}
        </td>
        <td className={`px-3 ${cp} font-medium text-slate-900 dark:text-slate-100`}>
          <div className="flex items-stretch">
            {indentPx > 0 && (
              <span
                aria-hidden
                style={{ width: indentPx }}
                className="shrink-0 border-r border-slate-200 dark:border-slate-700"
              />
            )}
            <div className={`flex flex-wrap items-center gap-1.5 ${depth > 0 ? 'pl-2' : ''}`}>
              <TaskTypeIcon type={task.type} size={13} />
              {titleEditing ? (
                <input
                  autoFocus
                  type="text"
                  value={titleDraft}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') { e.preventDefault(); commitTitle(); }
                    else if (e.key === 'Escape') { setTitleEditing(false); setTitleDraft(task.title); }
                  }}
                  onBlur={commitTitle}
                  className="min-w-0 flex-1 rounded border border-brand-400 bg-white px-1 py-0 text-xs font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-brand-500 dark:border-brand-500 dark:bg-slate-900 dark:text-slate-100"
                  data-cy="task-title-edit"
                />
              ) : (
                <span
                  className="truncate"
                  onDoubleClick={(e) => { e.stopPropagation(); setTitleDraft(task.title); setTitleEditing(true); }}
                  title="Double-click to rename"
                >
                  {task.title}
                </span>
              )}
            {hasSubtasks && (
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-normal text-brand-500">
                <Icon name="Layers" size={12} /> {task.subtaskCount}
              </span>
            )}
            {(() => {
              if (task.overallStatus === 'DONE' || task.overallStatus === 'CANCELLED') return null;
              const warnings = getTaskWarnings(task).filter((w) => w.label === 'Overdue');
              if (warnings.length === 0) return null;
              return (
                <span className="inline-flex shrink-0" title="Past due date">
                  <Badge tone={warnings[0].color}>Overdue</Badge>
                </span>
              );
            })()}
            </div>
          </div>
        </td>
        {vc('type') && (
          <td className={`px-3 ${cp} text-xs text-slate-600 dark:text-slate-400`}>
            <span className="inline-flex items-center gap-1.5">
              <TaskTypeIcon type={task.type} size={12} />
              {taskTypeMeta(task.type).label}
            </span>
          </td>
        )}

        {/* Status — inline editable */}
        {vc('status') && (
        <td className={`px-3 ${cp}`} onClick={(e) => e.stopPropagation()}>
          {editingField === 'status' ? (
            <select
              autoFocus
              value={task.overallStatus}
              onChange={(e) => handleInlineChange('overallStatus', e.target.value)}
              onBlur={() => setEditingField(null)}
              onKeyDown={(e) => { if (e.key === 'Escape') setEditingField(null); }}
              className="h-7 w-full rounded border border-slate-300 bg-white px-1 text-xs focus:outline-none focus:ring-2 focus:ring-brand dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="TODO">Todo</option>
              <option value="ACTIVE">Active</option>
              <option value="DONE">Done</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="cursor-pointer rounded transition-opacity hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                onClick={() => setEditingField('status')}
                title="Click to change status"
              >
                <Badge dot tone={displayStatus(task).color}>{displayStatus(task).label}</Badge>
              </button>
              {showSpinnerFor('status') && <Spinner size="sm" />}
            </div>
          )}
        </td>
        )}

        {/* Lifecycle — read-only chip */}
        {vc('lifecycle') && (
        <td className={`px-3 ${cp}`}>
          {/* TODO(workflow-engine): show lifecycle chip using currentStepUuid lookup once workflow tree is passed via context */}
          <span className="text-xs text-slate-400">
            {task.currentStepUuid ? '●' : '—'}
          </span>
        </td>
        )}

        {/* Priority — inline editable */}
        {vc('priority') && (
        <td className={`px-3 ${cp}`} onClick={(e) => e.stopPropagation()}>
          {editingField === 'priority' ? (
            <select
              autoFocus
              value={task.priority}
              onChange={(e) => handleInlineChange('priority', e.target.value)}
              onBlur={() => setEditingField(null)}
              onKeyDown={(e) => { if (e.key === 'Escape') setEditingField(null); }}
              className="h-7 w-full rounded border border-slate-300 bg-white px-1 text-xs focus:outline-none focus:ring-2 focus:ring-brand dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="NONE">None</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </select>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="flex cursor-pointer items-center gap-1.5 rounded px-1.5 py-0.5 -mx-1.5 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 dark:hover:bg-slate-700/50"
                onClick={() => setEditingField('priority')}
                title="Click to change priority"
              >
                <Icon name="Flag" size={12} className={priorityIconColor(task.priority)} />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{humanizeStatus(task.priority)}</span>
              </button>
              {showSpinnerFor('priority') && <Spinner size="sm" />}
            </div>
          )}
        </td>
        )}

        {/* Assignee — inline editable */}
        {vc('assignee') && (
        <td className={`px-3 ${cp}`} onClick={(e) => e.stopPropagation()}>
          {(() => {
            const list = task.assignees ?? (task.assignee ? [task.assignee] : []);
            if (list.length === 0) return <span className="text-xs text-slate-400">--</span>;
            return (
              <span
                className="flex items-center gap-1.5"
                title={list.map((u) => `${u.firstName} ${u.lastName}`).join(', ')}
              >
                <span className="flex -space-x-1.5 shrink-0">
                  {list.slice(0, 3).map((u) => (
                    <Avatar
                      key={u.uuid}
                      name={`${u.firstName} ${u.lastName}`}
                      src={u.avatarUrl}
                      size="sm"
                    />
                  ))}
                  {list.length > 3 && (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-[10px] font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                      +{list.length - 3}
                    </span>
                  )}
                </span>
                {list.length === 1 && (
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    {list[0].firstName}
                  </span>
                )}
              </span>
            );
          })()}
        </td>
        )}

        {vc('estimate') && <td className={`px-3 ${cp} text-xs text-slate-600 dark:text-slate-400`}>{formatDuration(task.estimatedTotalMinutes)}</td>}

        {vc('tracked') && (
          <td className={`px-3 ${cp} text-xs text-slate-600 dark:text-slate-400`}>
            {(task.actualTotalMinutes ?? 0) > 0 ? formatDuration(task.actualTotalMinutes ?? 0) : <span className="text-slate-400">—</span>}
          </td>
        )}

        {vc('myTime') && <MyTimeCell task={task} cp={cp} />}

        {/* Due date — inline editable */}
        {vc('due') && (
        <td className={`px-3 ${cp}`} onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center gap-1.5 text-xs">
            <DateField
              value={task.dueDate}
              onChange={(next) => handleInlineChange('dueDate', next)}
              placeholder="--"
              valueClassName={dueDateTextColor(task.dueDate)}
              ariaLabel="Due date"
            />
            {showSpinnerFor('dueDate') && <Spinner size="sm" />}
          </div>
        </td>
        )}
      </tr>
      {isHover && zone === 'after' && (
        <DropIndicator zone="after" indentPx={indentPx} colCount={colCount} />
      )}

      {/* Expanded with subtasks: render them as indented TaskRow siblings so they get the
          same columns, inline editing, and can themselves be expanded further. */}
      {isExpanded && hasSubtasks && (subtasks ?? []).map((sub) => (
        <TaskRow
          key={sub.uuid}
          task={sub}
          depth={depth + 1}
          {...shared}
        />
      ))}

    </>
  );
}

function formatRunningElapsed(startIso: string): string {
  const secs = Math.max(0, Math.floor((Date.now() - new Date(startIso).getTime()) / 1000));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function MyTimeCell({ task, cp }: { task: Task; cp: string }) {
  const { user } = useAuth();
  const userUuid = user?.uuid;
  const { data: running } = useRunningTimer(userUuid);
  const start = useStartTimer();
  const stop = useStopTimer();
  const pomodoro = usePomodoro();

  const runningOnThis = !!running && running.task?.uuid === task.uuid;
  const runningOnOther = !!running && !runningOnThis;
  const noUser = !userUuid;

  const [, setTick] = useState(0);
  useEffect(() => {
    if (!runningOnThis) return;
    const id = window.setInterval(() => setTick((v) => v + 1), 1000);
    return () => window.clearInterval(id);
  }, [runningOnThis]);

  function handleClick(e: React.MouseEvent) {
    e.stopPropagation();
    if (!userUuid) return;
    if (runningOnThis && running) {
      stop.mutate(running.uuid);
      pomodoro.stop();
    } else if (!runningOnOther) {
      const pref = readFocusPref();
      start.mutate(
        { taskUuid: task.uuid, userUuid },
        {
          onSuccess: () => {
            if (pref.enabled) pomodoro.start(pref.durationMinutes, { taskUuid: task.uuid });
          },
        },
      );
    }
  }

  const label = noUser
    ? 'Sign in to track time'
    : runningOnThis
      ? 'Stop timer'
      : runningOnOther
        ? 'Stop the running timer first'
        : 'Start timer';

  if (runningOnThis && running) {
    return (
      <td className={`px-3 ${cp}`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleClick}
            disabled={stop.isPending}
            title={label}
            aria-label={label}
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-red-500 text-white hover:bg-red-600"
          >
            <Icon name="Square" size={10} />
          </button>
          <span className="font-mono tabular-nums text-xs text-blue-600 dark:text-blue-400">
            {formatRunningElapsed(running.startTime)}
          </span>
        </div>
      </td>
    );
  }

  const total = task.userActualMinutes ?? 0;
  return (
    <td className={`px-3 ${cp}`} onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleClick}
          disabled={noUser || runningOnOther || start.isPending}
          title={label}
          aria-label={label}
          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded ${
            noUser || runningOnOther
              ? 'cursor-not-allowed text-slate-300 dark:text-slate-600'
              : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-200'
          }`}
        >
          <Icon name="Play" size={11} />
        </button>
        <span className="text-xs text-slate-600 dark:text-slate-400">
          {total > 0 ? formatDuration(total) : <span className="text-slate-400">—</span>}
        </span>
      </div>
    </td>
  );
}

function UnparentDropRow({ colCount, isOver }: { colCount: number; isOver: boolean }) {
  const { setNodeRef, isOver: droppableOver } = useDroppable({
    id: groupDroppableId('__unparent__'),
  });
  const active = isOver || droppableOver;
  return (
    <tr ref={setNodeRef}>
      <td
        colSpan={colCount}
        className={`border-t-2 border-dashed px-6 py-4 text-center text-xs transition-colors ${
          active
            ? 'border-brand-500 bg-brand-100/60 text-brand-700 dark:border-brand-400 dark:bg-brand-500/20 dark:text-brand-300'
            : 'border-brand-300 bg-brand-50/40 text-brand-600 dark:border-brand-700 dark:bg-brand-500/10 dark:text-brand-400'
        }`}
      >
        Drop here to promote to top level
      </td>
    </tr>
  );
}

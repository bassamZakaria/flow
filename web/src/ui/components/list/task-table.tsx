import { LifecycleStepStatus, Task, TaskLifecycleStep, User } from '@/core/types/domain';
import { Badge } from '../shared/badge';
import { Avatar } from '../shared/avatar';
import {
  displayStatus,
  formatDate,
  formatDuration,
  formatTaskNumber,
  getTaskWarnings,
  humanizeStatus,
  statusColor,
} from '@/core/utils/formatters';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLifecycleSteps } from '@/core/hooks/use-lifecycle';
import { useBulkUpdateTasks, useConvertToEpic, useCreateTask, useSubtasks, useUpdateTask } from '@/core/hooks/use-tasks';
import { useUsers } from '@/core/hooks/use-users';
import { ContextMenu, ContextMenuItem } from '../shared/context-menu';
import { useToast } from '@/ui/components/shared/toast';
import { Spinner } from '@/ui/components/shared/spinner';
import { DateField, dueDateTextColor, priorityIconColor } from '@/ui/components/shared/form-fields';
import { LifecycleChip } from '../task/lifecycle-chip';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ClipboardCopy,
  Copy,
  Flag,
  Layers,
  Trash2,
  X,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// Column resize hook
// ---------------------------------------------------------------------------

const DEFAULT_WIDTHS: Record<string, number> = {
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
  due: 112,
};

const MIN_COL_WIDTH = 60;

function useColumnResize(initialWidths: Record<string, number> = DEFAULT_WIDTHS) {
  const [widths, setWidths] = useState(initialWidths);
  const dragState = useRef<{ col: string; startX: number; startW: number } | null>(null);

  useEffect(() => {
    function onMouseMove(e: MouseEvent) {
      if (!dragState.current) return;
      const delta = e.clientX - dragState.current.startX;
      const newW = Math.max(MIN_COL_WIDTH, dragState.current.startW + delta);
      setWidths((prev) => ({ ...prev, [dragState.current!.col]: newW }));
    }
    function onMouseUp() {
      dragState.current = null;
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
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }

  return { widths, startResize };
}

function ResizeHandle({ col, onMouseDown }: { col: string; onMouseDown: (col: string, e: React.MouseEvent) => void }) {
  return (
    <div
      className="absolute right-0 top-0 h-full w-1 cursor-col-resize hover:bg-brand-400/50"
      onMouseDown={(e) => onMouseDown(col, e)}
      role="separator"
      aria-orientation="vertical"
    />
  );
}

interface Props {
  tasks: Task[];
  projectKey: string;
  onRowClick?: (task: Task) => void;
  groupBy?: string;
  visibleColumns?: Set<string>;
  density?: 'comfortable' | 'compact';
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

const ALL_COLUMNS = new Set(['type', 'status', 'lifecycle', 'priority', 'assignee', 'estimate', 'due']);

const RENDER_BATCH = 50;

export function TaskTable({ tasks, projectKey, onRowClick, groupBy, visibleColumns = ALL_COLUMNS, density = 'comfortable' }: Props) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const tableRef = useRef<HTMLDivElement>(null);
  const [renderLimit, setRenderLimit] = useState(RENDER_BATCH);
  const { widths, startResize } = useColumnResize();

  const col = (name: string) => visibleColumns.has(name);
  const cellPy = density === 'compact' ? 'py-1' : 'py-2';
  const cellText = density === 'compact' ? 'text-xs' : 'text-sm';

  // Multi-select state
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const lastClickedRef = useRef<string | null>(null);

  // Bulk action dropdown state
  const [bulkDropdown, setBulkDropdown] = useState<'status' | 'priority' | 'assignee' | null>(null);

  // Context menu state
  const [contextMenu, setContextMenu] = useState<{ position: { x: number; y: number }; task: Task } | null>(null);

  const bulkUpdate = useBulkUpdateTasks();
  const updateTask = useUpdateTask();
  const createTask = useCreateTask();
  const convertToEpic = useConvertToEpic();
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
        icon: <ClipboardCopy size={14} />,
        onClick: () => { void navigator.clipboard.writeText(taskKey); success('Copied to clipboard'); },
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
      {
        label: 'Duplicate task',
        icon: <Copy size={14} />,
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
        icon: <Trash2 size={14} />,
        danger: true,
        divider: true,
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
  const visibleColCount = 4 /* checkbox + expand + key + title */ + (col('type') ? 1 : 0) + (col('status') ? 1 : 0) + (col('lifecycle') ? 1 : 0) + (col('priority') ? 1 : 0) + (col('assignee') ? 1 : 0) + (col('estimate') ? 1 : 0) + (col('due') ? 1 : 0);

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
      className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-brand"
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
            <X size={16} />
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
            {/* Assignee dropdown */}
            <div className="relative">
              <button
                onClick={() => setBulkDropdown(bulkDropdown === 'assignee' ? null : 'assignee')}
                className="rounded bg-brand-600 px-3 py-1 text-xs font-medium hover:bg-brand-700"
              >
                Set Assignee
              </button>
              {bulkDropdown === 'assignee' && (
                <div className="absolute right-0 top-full mt-1 max-h-48 min-w-[180px] overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">
                  <button
                    className="block w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                    onClick={() => { handleBulkAction({ assigneeUuid: null }); setBulkDropdown(null); }}
                  >
                    Unassigned
                  </button>
                  {users.map((u: User) => (
                    <button
                      key={u.uuid}
                      className="block w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                      onClick={() => { handleBulkAction({ assigneeUuid: u.uuid }); setBulkDropdown(null); }}
                    >
                      {u.firstName} {u.lastName}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {/* Delete */}
            <button
              onClick={() => handleBulkAction({ overallStatus: 'CANCELLED' })}
              className="rounded bg-red-600 px-3 py-1 text-xs font-medium hover:bg-red-700"
            >
              <Trash2 size={14} className="inline mr-1" />
              Delete
            </button>
          </div>
        </div>
      )}

      <table className="w-full text-left text-sm" style={{ tableLayout: 'fixed' }}>
        <colgroup>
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
          {col('due') && <col style={{ width: widths.due }} />}
        </colgroup>
        <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 shadow-[inset_0_-1px_0_theme(colors.slate.200)] dark:bg-slate-900 dark:text-slate-400 dark:shadow-[inset_0_-1px_0_theme(colors.slate.700)]">
          <tr>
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
            <th className={`relative px-3 ${cellPy}`}>Key<ResizeHandle col="key" onMouseDown={startResize} /></th>
            <th className={`relative px-3 ${cellPy}`}>Title<ResizeHandle col="title" onMouseDown={startResize} /></th>
            {col('type') && <th className={`relative px-3 ${cellPy}`}>Type<ResizeHandle col="type" onMouseDown={startResize} /></th>}
            {col('status') && <th className={`relative px-3 ${cellPy}`}>Status<ResizeHandle col="status" onMouseDown={startResize} /></th>}
            {col('lifecycle') && <th className={`relative px-3 ${cellPy}`}>Lifecycle<ResizeHandle col="lifecycle" onMouseDown={startResize} /></th>}
            {col('priority') && <th className={`relative px-3 ${cellPy}`}>Priority<ResizeHandle col="priority" onMouseDown={startResize} /></th>}
            {col('assignee') && <th className={`relative px-3 ${cellPy}`}>Assignee<ResizeHandle col="assignee" onMouseDown={startResize} /></th>}
            {col('estimate') && <th className={`relative px-3 ${cellPy}`}>Est.<ResizeHandle col="estimate" onMouseDown={startResize} /></th>}
            {col('due') && <th className={`relative px-3 ${cellPy}`}>Due<ResizeHandle col="due" onMouseDown={startResize} /></th>}
          </tr>
        </thead>
        <tbody>
          {groups ? (
            groups.map(([groupName, groupTasks]) => (
              <GroupSection
                key={groupName}
                label={groupLabel}
                groupName={groupName}
                tasks={groupTasks}
                projectKey={projectKey}
                expanded={expanded}
                collapsed={collapsedGroups.has(groupName)}
                onToggleRow={toggle}
                onToggleGroup={() => toggleGroup(groupName)}
                onRowClick={onRowClick}
                selected={selected}
                onToggleSelect={toggleSelect}
                onContextMenu={handleContextMenu}
                visibleColumns={visibleColumns}
                density={density}
                colCount={visibleColCount}
              />
            ))
          ) : (
            tasks.slice(0, renderLimit).map((task) => (
              <TaskRow
                key={task.uuid}
                task={task}
                projectKey={projectKey}
                expanded={expanded.has(task.uuid)}
                onToggle={() => toggle(task.uuid)}
                onClick={() => onRowClick?.(task)}
                onSubtaskClick={(sub) => onRowClick?.(sub)}
                isSelected={selected.has(task.uuid)}
                onToggleSelect={toggleSelect}
                onContextMenu={handleContextMenu}
                visibleColumns={visibleColumns}
                density={density}
                colCount={visibleColCount}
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
          {tasks.length === 0 && (
            <tr>
              <td colSpan={visibleColCount} className="px-6 py-10 text-center text-sm text-slate-500">
                No tasks yet
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Context Menu */}
      {contextMenu && (
        <ContextMenu
          items={buildContextMenuItems(contextMenu.task)}
          position={contextMenu.position}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
}

function GroupSection({
  label,
  groupName,
  tasks,
  projectKey,
  expanded,
  collapsed,
  onToggleRow,
  onToggleGroup,
  onRowClick,
  selected,
  onToggleSelect,
  onContextMenu,
  visibleColumns,
  density,
  colCount,
}: {
  label: string;
  groupName: string;
  tasks: Task[];
  projectKey: string;
  expanded: Set<string>;
  collapsed: boolean;
  onToggleRow: (uuid: string) => void;
  onToggleGroup: () => void;
  onRowClick?: (task: Task) => void;
  selected: Set<string>;
  onToggleSelect: (uuid: string, shiftKey: boolean) => void;
  onContextMenu: (e: React.MouseEvent, task: Task) => void;
  visibleColumns: Set<string>;
  density: 'comfortable' | 'compact';
  colCount: number;
}) {
  const [groupLimit, setGroupLimit] = useState(RENDER_BATCH);
  const visible = tasks.slice(0, groupLimit);
  const hasMore = tasks.length > groupLimit;

  return (
    <>
      <tr
        className="cursor-pointer border-t border-slate-200 bg-slate-100 dark:border-slate-600 dark:bg-slate-900/60"
        onClick={onToggleGroup}
      >
        <td colSpan={colCount} className="px-4 py-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
            {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
            {label}: {humanizeStatus(groupName)}
            <span className="font-normal text-slate-400 dark:text-slate-500">({tasks.length})</span>
          </div>
        </td>
      </tr>
      {!collapsed && visible.map((task) => (
        <TaskRow
          key={task.uuid}
          task={task}
          projectKey={projectKey}
          expanded={expanded.has(task.uuid)}
          onToggle={() => onToggleRow(task.uuid)}
          onClick={() => onRowClick?.(task)}
          onSubtaskClick={(sub) => onRowClick?.(sub)}
          isSelected={selected.has(task.uuid)}
          onToggleSelect={onToggleSelect}
          onContextMenu={onContextMenu}
          visibleColumns={visibleColumns}
          density={density}
          colCount={colCount}
        />
      ))}
      {!collapsed && hasMore && (
        <tr>
          <td colSpan={colCount} className="px-6 py-2 text-center">
            <button
              onClick={(e) => { e.stopPropagation(); setGroupLimit((l) => l + RENDER_BATCH); }}
              className="rounded-md bg-slate-100 px-4 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600"
            >
              Show {Math.min(RENDER_BATCH, tasks.length - groupLimit)} more ({tasks.length - groupLimit} remaining)
            </button>
          </td>
        </tr>
      )}
    </>
  );
}

function TaskRow({
  task,
  projectKey,
  expanded,
  onToggle,
  onClick,
  onSubtaskClick,
  isSelected,
  onToggleSelect,
  onContextMenu,
  visibleColumns = ALL_COLUMNS,
  density = 'comfortable',
  colCount = 10,
}: {
  task: Task;
  projectKey: string;
  expanded: boolean;
  onToggle: () => void;
  onClick: () => void;
  onSubtaskClick: (sub: Task) => void;
  isSelected?: boolean;
  onToggleSelect?: (uuid: string, shiftKey: boolean) => void;
  onContextMenu?: (e: React.MouseEvent, task: Task) => void;
  visibleColumns?: Set<string>;
  density?: 'comfortable' | 'compact';
  colCount?: number;
}) {
  const isEpic = task.type === 'EPIC';
  const { data: lifecycleData } = useLifecycleSteps(expanded && !isEpic ? task.uuid : undefined);
  const lifecycleSteps: TaskLifecycleStep[] = (lifecycleData?.phases ?? []).flatMap((p) => p.steps);
  const { data: subtasks } = useSubtasks(expanded && isEpic ? task.uuid : undefined);
  const updateTask = useUpdateTask();
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];

  const vc = (name: string) => visibleColumns.has(name);
  const cp = density === 'compact' ? 'py-1' : 'py-2';

  // Inline editing state
  const [editingField, setEditingField] = useState<'status' | 'priority' | 'assignee' | 'dueDate' | null>(null);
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

  return (
    <>
      <tr
        className={`group cursor-pointer border-b border-slate-100 transition-colors hover:bg-brand-50/30 dark:border-slate-800 dark:hover:bg-brand-500/5 ${isSelected ? 'bg-brand-50/60 dark:bg-brand-500/10' : ''}`}
        onClick={onClick}
        onContextMenu={(e) => onContextMenu?.(e, task)}
      >
        {/* Checkbox column */}
        <td className={`px-3 ${cp}`} onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={!!isSelected}
            onChange={(e) => {
              e.stopPropagation();
              onToggleSelect?.(task.uuid, e.nativeEvent instanceof MouseEvent ? e.nativeEvent.shiftKey : false);
            }}
            onClick={(e) => e.stopPropagation()}
            className="h-4 w-4 rounded border-slate-300 text-brand-500 focus:ring-brand dark:border-slate-600"
            aria-label={`Select ${task.title}`}
          />
        </td>
        <td className={`px-3 ${cp}`}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggle();
            }}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-brand"
            aria-expanded={expanded}
            aria-label={`${expanded ? 'Collapse' : 'Expand'} ${task.title}`}
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        </td>
        <td className={`px-3 ${cp} font-mono text-xs text-slate-500`}>
          {formatTaskNumber(projectKey, task.taskNumber)}
        </td>
        <td className={`px-3 ${cp} font-medium text-slate-900 dark:text-slate-100`}>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate">{task.title}</span>
            {(task.subtaskCount ?? 0) > 0 && (
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-normal text-brand-500">
                <Layers size={12} /> {task.subtaskCount}
              </span>
            )}
            {getTaskWarnings(task).map((w) => (
              <Badge key={w.key} tone={w.color}>{w.label}</Badge>
            ))}
          </div>
        </td>
        {vc('type') && <td className={`px-3 ${cp} text-xs text-slate-600 dark:text-slate-400`}>{task.type}</td>}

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
          {task.currentPhase ? (
            <LifecycleChip
              phase={task.currentPhase}
              step={task.currentLifecycleStep}
              size="sm"
            />
          ) : (
            <span className="text-xs text-slate-400">—</span>
          )}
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
                <Flag size={12} className={priorityIconColor(task.priority)} />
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
          {editingField === 'assignee' ? (
            <select
              autoFocus
              value={task.assignee?.uuid ?? ''}
              onChange={(e) => handleInlineChange('assigneeUuid', e.target.value)}
              onBlur={() => setEditingField(null)}
              onKeyDown={(e) => { if (e.key === 'Escape') setEditingField(null); }}
              className="h-7 w-full rounded border border-slate-300 bg-white px-1 text-xs focus:outline-none focus:ring-2 focus:ring-brand dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">Unassigned</option>
              {users.map((u: User) => (
                <option key={u.uuid} value={u.uuid}>{u.firstName} {u.lastName}</option>
              ))}
            </select>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="cursor-pointer rounded px-1.5 py-0.5 -mx-1.5 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 dark:hover:bg-slate-700/50"
                onClick={() => setEditingField('assignee')}
                title="Click to change assignee"
              >
                {task.assignee ? (
                  <span className="flex items-center gap-1.5">
                    <Avatar name={`${task.assignee.firstName} ${task.assignee.lastName}`} size="sm" />
                    <span className="text-xs text-slate-600 dark:text-slate-400">{task.assignee.firstName}</span>
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">--</span>
                )}
              </button>
              {showSpinnerFor('assignee') && <Spinner size="sm" />}
            </div>
          )}
        </td>
        )}

        {vc('estimate') && <td className={`px-3 ${cp} text-xs text-slate-600 dark:text-slate-400`}>{formatDuration(task.estimatedTotalMinutes)}</td>}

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

      {/* Expanded: Epic shows subtasks, regular tasks show phases */}
      {expanded && isEpic && (
        <tr className="border-t border-slate-100 bg-slate-50/40 dark:border-slate-700 dark:bg-slate-800/40">
          <td colSpan={colCount} className="py-1">
            {(subtasks ?? []).length === 0 ? (
              <div className="px-10 py-4 text-xs text-slate-500 dark:text-slate-400">No subtasks yet.</div>
            ) : (
              <table className="w-full text-left text-sm">
                <tbody>
                  {(subtasks ?? []).map((sub) => (
                    <tr
                      key={sub.uuid}
                      className="cursor-pointer border-t border-slate-100 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/50"
                      onClick={() => onSubtaskClick(sub)}
                    >
                      <td className="w-10 px-3 py-1.5 pl-10">
                        {sub.overallStatus === 'DONE' ? (
                          <CheckCircle2 size={14} className="text-green-500" />
                        ) : (
                          <Circle size={14} className="text-slate-300 dark:text-slate-600" />
                        )}
                      </td>
                      <td className="w-24 px-3 py-1.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                        {formatTaskNumber(projectKey, sub.taskNumber)}
                      </td>
                      <td className={`px-3 py-1.5 text-sm ${sub.overallStatus === 'DONE' ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-800 dark:text-slate-200'}`}>
                        {sub.title}
                      </td>
                      {vc('type') && <td className="w-24 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400">{sub.type}</td>}
                      {vc('status') && (
                      <td className="w-28 px-3 py-1.5">
                        <Badge tone={statusColor(sub.overallStatus)}>{humanizeStatus(sub.overallStatus)}</Badge>
                      </td>
                      )}
                      {vc('priority') && (
                      <td className="w-28 px-3 py-1.5">
                        <div className="flex items-center gap-1.5">
                          <Flag size={12} className={priorityIconColor(sub.priority)} />
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{humanizeStatus(sub.priority)}</span>
                        </div>
                      </td>
                      )}
                      {vc('assignee') && (
                      <td className="w-28 px-3 py-1.5">
                        {sub.assignee ? (
                          <div className="flex items-center gap-1.5">
                            <Avatar name={`${sub.assignee.firstName} ${sub.assignee.lastName}`} size="sm" />
                            <span className="text-xs text-slate-600 dark:text-slate-400">{sub.assignee.firstName}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">---</span>
                        )}
                      </td>
                      )}
                      {vc('estimate') && <td className="w-24 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400">{formatDuration(sub.estimatedTotalMinutes)}</td>}
                      {vc('due') && (
                        <td className="w-28 px-3 py-1.5 text-xs">
                          <span className={dueDateTextColor(sub.dueDate)}>
                            {sub.dueDate ? formatDate(sub.dueDate) : '—'}
                          </span>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </td>
        </tr>
      )}

      {expanded && !isEpic && lifecycleSteps.length > 0 && (
        <tr className="border-t border-slate-100 bg-slate-50/40 dark:border-slate-700 dark:bg-slate-800/40">
          <td colSpan={colCount} className="px-10 py-3">
            <div className="flex flex-wrap gap-1.5">
              {lifecycleSteps.map((step: TaskLifecycleStep) => (
                <Badge
                  key={step.uuid}
                  tone={
                    step.status === LifecycleStepStatus.Active ? 'bg-brand-100 text-brand-700' :
                    step.status === LifecycleStepStatus.Done ? 'bg-green-100 text-green-700' :
                    step.status === LifecycleStepStatus.Skipped ? 'bg-slate-100 text-slate-400 line-through' :
                    'bg-slate-100 text-slate-500'
                  }
                >
                  {humanizeStatus(step.stepKey)}
                  {step.timeSpentMinutes > 0 && ` (${formatDuration(step.timeSpentMinutes)})`}
                </Badge>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

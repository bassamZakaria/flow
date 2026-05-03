import { useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { Project, Task, TaskPriority } from '@/core/types/domain';
import { TaskOverallStatus, TaskType, TaskPriority as Priority } from '@/core/types/domain';
import type { GroupBy } from '@/core/types/view';
import { humanizeStatus } from '@/core/utils/formatters';
import { Button } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import { TaskFeedRow } from './task-feed-row';
import { TaskFeedLane } from './task-feed-lane';
import { TaskFeedEmpty } from './task-feed-empty';

const ROW_HEIGHT = 56;
const ROW_OVERSCAN = 6;

const STATUS_ORDER: TaskOverallStatus[] = [
  TaskOverallStatus.Todo,
  TaskOverallStatus.Active,
  TaskOverallStatus.Done,
  TaskOverallStatus.Cancelled,
];

const STATUS_ACCENT: Record<string, string> = {
  TODO: 'bg-slate-400',
  ACTIVE: 'bg-blue-500',
  DONE: 'bg-emerald-500',
  CANCELLED: 'bg-slate-400',
};

const PRIORITY_ORDER: Priority[] = [
  Priority.Urgent,
  Priority.High,
  Priority.Medium,
  Priority.Low,
  Priority.None,
];

const PRIORITY_ACCENT: Record<string, string> = {
  URGENT: 'bg-red-500',
  HIGH: 'bg-orange-500',
  MEDIUM: 'bg-blue-500',
  LOW: 'bg-slate-400',
  NONE: 'bg-slate-300',
};

const TYPE_ORDER: TaskType[] = [TaskType.Epic, TaskType.Task, TaskType.Bug];

export interface TaskFeedProps {
  tasks: Task[];
  /** When provided, used to render the project breadcrumb on each row.
   *  Pass an array indexed by project id for cross-project (Everything) view. */
  projectsById?: Record<number, Pick<Project, 'key' | 'name' | 'uuid'>>;
  /** Single-project pages can pass a fallback key for rows that lack project data. */
  projectKeyFallback?: string;

  /** Active group dimension. Empty string => no grouping (one big lane). */
  groupBy: GroupBy;

  /** Stable id used to key the per-lane collapse persistence
   *  (e.g. `list:${projectUuid}` or `everything:${workspaceUuid}`). */
  storageNamespace: string;

  /** Selection state — owner-managed so multi-select can span pagination. */
  selectedUuids: Set<string>;
  onToggleSelect: (uuid: string) => void;

  /** Optional focused row uuid — used by keyboard nav (PR 3 wires this). */
  focusedUuid?: string | null;

  onOpenTask: (task: Task) => void;

  onChangePriority: (uuid: string, next: TaskPriority) => void;
  onChangeDueDate: (uuid: string, next: string | null) => void;

  /** Track in-flight inline edits so the row can render a spinner. */
  pendingByUuid?: Record<string, 'priority' | 'dueDate' | null>;

  hasActiveFilters: boolean;
  onClearFilters?: () => void;
  onCreateTask?: () => void;
  /** Shown next to a lane header — same callback used for the empty state primary action. */
  onCreateInLane?: (laneKey: string) => void;
}

interface Lane {
  key: string;
  label: string;
  accentClassName?: string;
  tasks: Task[];
}

function buildLanes(
  tasks: Task[],
  groupBy: GroupBy,
  projectsById: Record<number, Pick<Project, 'key' | 'name' | 'uuid'>> | undefined,
): Lane[] {
  if (!groupBy) {
    return [{ key: 'all', label: 'All tasks', tasks }];
  }

  const buckets = new Map<string, Task[]>();

  function push(key: string, t: Task) {
    const existing = buckets.get(key);
    if (existing) existing.push(t);
    else buckets.set(key, [t]);
  }

  for (const t of tasks) {
    if (groupBy === 'overallStatus') push(t.overallStatus, t);
    else if (groupBy === 'priority') push(t.priority || Priority.None, t);
    else if (groupBy === 'type') push(t.type, t);
    else if (groupBy === 'assignee') {
      const list = t.assignees ?? (t.assignee ? [t.assignee] : []);
      if (list.length === 0) push('__unassigned__', t);
      else for (const u of list) push(u.uuid, t);
    }
  }

  if (groupBy === 'overallStatus') {
    return STATUS_ORDER
      .filter((s) => buckets.has(s))
      .map((s) => ({
        key: s,
        label: humanizeStatus(s),
        accentClassName: STATUS_ACCENT[s],
        tasks: buckets.get(s) ?? [],
      }));
  }
  if (groupBy === 'priority') {
    return PRIORITY_ORDER
      .filter((p) => buckets.has(p))
      .map((p) => ({
        key: p,
        label: humanizeStatus(p),
        accentClassName: PRIORITY_ACCENT[p],
        tasks: buckets.get(p) ?? [],
      }));
  }
  if (groupBy === 'type') {
    return TYPE_ORDER
      .filter((t) => buckets.has(t))
      .map((t) => ({ key: t, label: humanizeStatus(t), tasks: buckets.get(t) ?? [] }));
  }
  if (groupBy === 'assignee') {
    const out: Lane[] = [];
    if (buckets.has('__unassigned__')) {
      out.push({
        key: '__unassigned__',
        label: 'Unassigned',
        tasks: buckets.get('__unassigned__') ?? [],
      });
    }
    for (const [uuid, ts] of buckets) {
      if (uuid === '__unassigned__') continue;
      const sample = ts[0];
      const list = sample.assignees ?? (sample.assignee ? [sample.assignee] : []);
      const u = list.find((x) => x.uuid === uuid);
      const label = u ? `${u.firstName} ${u.lastName}` : 'Member';
      out.push({ key: uuid, label, tasks: ts });
    }
    return out;
  }

  // Fallback (shouldn't hit — GroupBy is a closed union).
  void projectsById;
  return Array.from(buckets.entries()).map(([key, ts]) => ({ key, label: key, tasks: ts }));
}

interface CollapsedState {
  set: Set<string>;
  toggle: (laneKey: string) => void;
}

function useLaneCollapse(namespace: string, groupBy: GroupBy): CollapsedState {
  const storageKey = `flow:feed:collapsed:${namespace}:${groupBy || 'none'}`;
  const [set, setSet] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set();
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw) as string[];
      return new Set(parsed);
    } catch {
      return new Set();
    }
  });
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify([...set]));
    } catch {
      /* ignore quota errors */
    }
  }, [set, storageKey]);
  return {
    set,
    toggle: (laneKey: string) =>
      setSet((prev) => {
        const next = new Set(prev);
        if (next.has(laneKey)) next.delete(laneKey);
        else next.add(laneKey);
        return next;
      }),
  };
}

export function TaskFeed({
  tasks,
  projectsById,
  projectKeyFallback,
  groupBy,
  storageNamespace,
  selectedUuids,
  onToggleSelect,
  focusedUuid,
  onOpenTask,
  onChangePriority,
  onChangeDueDate,
  pendingByUuid,
  hasActiveFilters,
  onClearFilters,
  onCreateTask,
  onCreateInLane,
}: TaskFeedProps) {
  const lanes = useMemo(
    () => buildLanes(tasks, groupBy, projectsById),
    [tasks, groupBy, projectsById],
  );
  const collapse = useLaneCollapse(storageNamespace, groupBy);

  if (tasks.length === 0) {
    return (
      <TaskFeedEmpty
        hasFilters={hasActiveFilters}
        onClearFilters={onClearFilters}
        onCreate={onCreateTask}
      />
    );
  }

  return (
    <div className="space-y-1">
      {lanes.map((lane) => (
        <TaskFeedLaneBody
          key={lane.key}
          lane={lane}
          collapsed={collapse.set.has(lane.key)}
          onToggle={() => collapse.toggle(lane.key)}
          projectsById={projectsById}
          projectKeyFallback={projectKeyFallback}
          selectedUuids={selectedUuids}
          onToggleSelect={onToggleSelect}
          focusedUuid={focusedUuid}
          onOpenTask={onOpenTask}
          onChangePriority={onChangePriority}
          onChangeDueDate={onChangeDueDate}
          pendingByUuid={pendingByUuid}
          onCreateInLane={onCreateInLane}
        />
      ))}
    </div>
  );
}

interface LaneBodyProps {
  lane: Lane;
  collapsed: boolean;
  onToggle: () => void;
  projectsById: Record<number, Pick<Project, 'key' | 'name' | 'uuid'>> | undefined;
  projectKeyFallback: string | undefined;
  selectedUuids: Set<string>;
  onToggleSelect: (uuid: string) => void;
  focusedUuid: string | null | undefined;
  onOpenTask: (task: Task) => void;
  onChangePriority: (uuid: string, next: TaskPriority) => void;
  onChangeDueDate: (uuid: string, next: string | null) => void;
  pendingByUuid: Record<string, 'priority' | 'dueDate' | null> | undefined;
  onCreateInLane: ((laneKey: string) => void) | undefined;
}

const LANE_VIRTUALIZATION_THRESHOLD = 30;

function TaskFeedLaneBody({
  lane,
  collapsed,
  onToggle,
  projectsById,
  projectKeyFallback,
  selectedUuids,
  onToggleSelect,
  focusedUuid,
  onOpenTask,
  onChangePriority,
  onChangeDueDate,
  pendingByUuid,
  onCreateInLane,
}: LaneBodyProps) {
  const trailing =
    onCreateInLane && !collapsed ? (
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onCreateInLane(lane.key)}
        aria-label={`Add task to ${lane.label}`}
      >
        <Icon name="Plus" size="sm" />
        <span className="hidden sm:inline">Add task</span>
      </Button>
    ) : null;

  return (
    <TaskFeedLane
      laneKey={lane.key}
      label={lane.label}
      count={lane.tasks.length}
      collapsed={collapsed}
      onToggle={onToggle}
      accentClassName={lane.accentClassName}
      trailing={trailing}
    >
      {lane.tasks.length >= LANE_VIRTUALIZATION_THRESHOLD ? (
        <VirtualLaneRows
          lane={lane}
          projectsById={projectsById}
          projectKeyFallback={projectKeyFallback}
          selectedUuids={selectedUuids}
          onToggleSelect={onToggleSelect}
          focusedUuid={focusedUuid}
          onOpenTask={onOpenTask}
          onChangePriority={onChangePriority}
          onChangeDueDate={onChangeDueDate}
          pendingByUuid={pendingByUuid}
        />
      ) : (
        lane.tasks.map((task) => {
          const project = projectsById?.[task.projectId];
          return (
            <TaskFeedRow
              key={task.uuid}
              task={task}
              project={project}
              projectKeyFallback={projectKeyFallback}
              selected={selectedUuids.has(task.uuid)}
              focused={focusedUuid === task.uuid}
              onToggleSelect={() => onToggleSelect(task.uuid)}
              onOpen={() => onOpenTask(task)}
              onChangePriority={(p) => onChangePriority(task.uuid, p)}
              onChangeDueDate={(d) => onChangeDueDate(task.uuid, d)}
              pendingField={pendingByUuid?.[task.uuid] ?? null}
            />
          );
        })
      )}
    </TaskFeedLane>
  );
}

function VirtualLaneRows({
  lane,
  projectsById,
  projectKeyFallback,
  selectedUuids,
  onToggleSelect,
  focusedUuid,
  onOpenTask,
  onChangePriority,
  onChangeDueDate,
  pendingByUuid,
}: Omit<LaneBodyProps, 'collapsed' | 'onToggle' | 'onCreateInLane'>) {
  const parentRef = useRef<HTMLDivElement | null>(null);
  const virtualizer = useVirtualizer({
    count: lane.tasks.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: ROW_OVERSCAN,
    getItemKey: (index) => lane.tasks[index].uuid,
  });

  const totalSize = virtualizer.getTotalSize();

  return (
    <div
      ref={parentRef}
      className="max-h-[60vh] overflow-y-auto"
      style={{ contain: 'strict' }}
    >
      <div style={{ height: totalSize, position: 'relative', width: '100%' }}>
        {virtualizer.getVirtualItems().map((vi) => {
          const task = lane.tasks[vi.index];
          const project = projectsById?.[task.projectId];
          return (
            <div
              key={task.uuid}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${vi.start}px)`,
              }}
            >
              <TaskFeedRow
                task={task}
                project={project}
                projectKeyFallback={projectKeyFallback}
                selected={selectedUuids.has(task.uuid)}
                focused={focusedUuid === task.uuid}
                onToggleSelect={() => onToggleSelect(task.uuid)}
                onOpen={() => onOpenTask(task)}
                onChangePriority={(p) => onChangePriority(task.uuid, p)}
                onChangeDueDate={(d) => onChangeDueDate(task.uuid, d)}
                pendingField={pendingByUuid?.[task.uuid] ?? null}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

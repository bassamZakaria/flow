import { useState } from 'react';
import { GitBranch, Plus, X } from 'lucide-react';
import { useDependencies, useAddDependency, useRemoveDependency, useTasksForProject } from '@/core/hooks/use-tasks';
import { Task, TaskDependency } from '@/core/types/domain';
import { Badge } from '../shared/badge';
import { Button } from '@/ui/primitives/button';
import { Select } from '@/ui/primitives/input';
import { formatTaskNumber, humanizeStatus, statusColor } from '@/core/utils/formatters';

interface Props {
  taskUuid: string;
  projectUuid?: string;
  projectKey: string;
}

const DEP_TYPES = [
  { value: 'FINISH_TO_START', label: 'Finish to Start' },
  { value: 'START_TO_START', label: 'Start to Start' },
  { value: 'FINISH_TO_FINISH', label: 'Finish to Finish' },
  { value: 'START_TO_FINISH', label: 'Start to Finish' },
] as const;

export function DependenciesSection({ taskUuid, projectUuid, projectKey }: Props) {
  const { data: dependencies } = useDependencies(taskUuid);
  const addDep = useAddDependency();
  const removeDep = useRemoveDependency();
  const [showAdd, setShowAdd] = useState(false);
  const [selectedTask, setSelectedTask] = useState('');
  const [depType, setDepType] = useState<string>('FINISH_TO_START');

  // Load tasks from same project for the picker
  const { data: tasksData } = useTasksForProject(showAdd ? projectUuid : undefined, { pageSize: 100 });

  if (!dependencies) return null;

  // Separate into predecessors (waiting on) and successors (blocking).
  // If predecessorTask matches our task, we are the predecessor => the other task is our successor (we block it).
  // If successorTask matches our task, we are the successor => the other task is our predecessor (we wait on it).
  const waitingOn: { dep: TaskDependency; task: Task }[] = [];
  const blocking: { dep: TaskDependency; task: Task }[] = [];

  for (const dep of dependencies) {
    if (dep.predecessorTask?.uuid === taskUuid && dep.successorTask) {
      blocking.push({ dep, task: dep.successorTask });
    } else if (dep.successorTask?.uuid === taskUuid && dep.predecessorTask) {
      waitingOn.push({ dep, task: dep.predecessorTask });
    } else if (dep.predecessorTask && dep.predecessorTask.uuid !== taskUuid) {
      waitingOn.push({ dep, task: dep.predecessorTask });
    } else if (dep.successorTask && dep.successorTask.uuid !== taskUuid) {
      blocking.push({ dep, task: dep.successorTask });
    }
  }

  // Filter out already-linked tasks
  const linkedUuids = new Set(dependencies.flatMap((d) => [
    d.predecessorTask?.uuid,
    d.successorTask?.uuid,
  ].filter(Boolean)));
  linkedUuids.add(taskUuid);
  const availableTasks = (tasksData?.items ?? []).filter((t) => !linkedUuids.has(t.uuid));

  function handleAdd() {
    if (!selectedTask) return;
    addDep.mutate({ taskUuid, targetTaskUuid: selectedTask, type: depType });
    setSelectedTask('');
    setDepType('FINISH_TO_START');
    setShowAdd(false);
  }

  function renderDepRow(dep: TaskDependency, task: Task) {
    return (
      <div
        key={dep.uuid}
        className="group flex items-center gap-3 rounded-md border border-slate-100 px-3 py-2 dark:border-slate-700"
      >
        <GitBranch size={14} className="shrink-0 text-slate-400 dark:text-slate-500" />
        <div className="flex-1 min-w-0">
          <span className="mr-2 font-mono text-xs text-slate-500 dark:text-slate-400">
            {formatTaskNumber(projectKey, task.taskNumber)}
          </span>
          <span className="text-sm text-slate-900 dark:text-slate-100">{task.title}</span>
        </div>
        <Badge tone={statusColor(task.overallStatus)} className="text-[10px]">
          {humanizeStatus(task.overallStatus)}
        </Badge>
        <button
          onClick={() => removeDep.mutate(dep.uuid)}
          className="rounded p-0.5 text-slate-300 opacity-0 transition-opacity hover:text-red-500 group-hover:opacity-100 dark:text-slate-600 dark:hover:text-red-400"
          aria-label={`Remove dependency ${task.title}`}
        >
          <X size={14} />
        </button>
      </div>
    );
  }

  const totalCount = waitingOn.length + blocking.length;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
          <GitBranch size={16} />
          Dependencies
          {totalCount > 0 && (
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{totalCount}</span>
          )}
        </div>
        <Button size="sm" variant="ghost" onClick={() => setShowAdd(!showAdd)}>
          <Plus size={14} /> Add
        </Button>
      </div>

      {showAdd && (
        <div className="mb-3 space-y-2">
          <Select
            value={selectedTask}
            onChange={(e) => setSelectedTask(e.target.value)}
            className="h-8 text-xs"
            aria-label="Select a task"
          >
            <option value="">Select a task...</option>
            {availableTasks.map((t) => (
              <option key={t.uuid} value={t.uuid}>
                {formatTaskNumber(projectKey, t.taskNumber)} — {t.title}
              </option>
            ))}
          </Select>
          <div className="flex gap-2">
            <Select
              value={depType}
              onChange={(e) => setDepType(e.target.value)}
              className="h-8 flex-1 text-xs"
              aria-label="Dependency type"
            >
              {DEP_TYPES.map((dt) => (
                <option key={dt.value} value={dt.value}>{dt.label}</option>
              ))}
            </Select>
            <Button size="sm" onClick={handleAdd} disabled={!selectedTask || addDep.isPending}>
              {addDep.isPending ? '...' : 'Add'}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setShowAdd(false); setSelectedTask(''); }}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {waitingOn.length > 0 && (
        <div className="mb-3">
          <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Waiting on
          </div>
          <div className="space-y-1">
            {waitingOn.map(({ dep, task }) => renderDepRow(dep, task))}
          </div>
        </div>
      )}

      {blocking.length > 0 && (
        <div className="mb-3">
          <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Blocking
          </div>
          <div className="space-y-1">
            {blocking.map(({ dep, task }) => renderDepRow(dep, task))}
          </div>
        </div>
      )}

      {totalCount === 0 && !showAdd && (
        <div className="rounded-md border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-600 dark:text-slate-500">
          No dependencies — click <strong>Add</strong> to set up task dependencies
        </div>
      )}
    </div>
  );
}

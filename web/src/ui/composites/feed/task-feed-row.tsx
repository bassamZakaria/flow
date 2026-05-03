import { memo } from 'react';
import type { Task, TaskPriority, Project } from '@/core/types/domain';
import { Avatar, Checkbox, Spinner } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import { TaskTypeIcon } from '../shared/task-type-icon';
import {
  DateField,
  dueDateIconColor,
  dueDateTextColor,
  priorityIconColor,
} from '../shared/form-fields';
import {
  formatDuration,
  formatTaskNumber,
  humanizeStatus,
} from '@/core/utils/formatters';

export interface TaskFeedRowProps {
  task: Task;
  /** Optional project context — used when rendering the workspace-wide feed. */
  project?: Pick<Project, 'key' | 'name' | 'uuid'>;
  /** Project key fallback when the full project record isn't loaded. */
  projectKeyFallback?: string;
  selected: boolean;
  focused: boolean;
  onToggleSelect: () => void;
  onOpen: () => void;
  onChangePriority: (next: TaskPriority) => void;
  onChangeDueDate: (next: string | null) => void;
  /** Pending field shows a small spinner next to the affected control. */
  pendingField?: 'priority' | 'dueDate' | null;
}

function TaskFeedRowImpl({
  task,
  project,
  projectKeyFallback,
  selected,
  focused,
  onToggleSelect,
  onOpen,
  onChangePriority,
  onChangeDueDate,
  pendingField,
}: TaskFeedRowProps) {
  const projectKey = project?.key ?? projectKeyFallback ?? '';
  const taskKey = projectKey ? formatTaskNumber(projectKey, task.taskNumber) : `#${task.taskNumber}`;
  const assignees = task.assignees ?? (task.assignee ? [task.assignee] : []);
  const tracked = task.actualTotalMinutes ?? 0;
  const estimate = task.estimatedTotalMinutes ?? 0;
  const subtaskCount = task.subtaskCount ?? task.subtasks?.length ?? 0;

  return (
    <div
      role="row"
      aria-selected={selected}
      data-task-uuid={task.uuid}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('[data-stop-row]')) return;
        onOpen();
      }}
      className={[
        'group relative flex cursor-pointer items-stretch gap-3 border-b border-slate-100 px-3 py-2.5 transition-colors',
        'dark:border-slate-800',
        selected
          ? 'bg-brand-50/40 dark:bg-brand-500/10'
          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40',
        focused ? 'before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-brand-500' : '',
      ].join(' ')}
    >
      <div className="flex w-5 shrink-0 items-center justify-center pt-0.5" data-stop-row>
        <span
          className={[
            'transition-opacity',
            selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
          ].join(' ')}
        >
          <Checkbox
            checked={selected}
            onChange={onToggleSelect}
            aria-label={selected ? `Deselect ${taskKey}` : `Select ${taskKey}`}
          />
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-2">
          <TaskTypeIcon type={task.type} size={14} />
          <button
            type="button"
            data-stop-row
            onClick={(e) => {
              e.stopPropagation();
              const select = e.currentTarget.querySelector('select');
              if (select instanceof HTMLSelectElement) select.focus();
            }}
            className="relative flex h-5 shrink-0 items-center gap-1 rounded px-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-700/60"
            title="Change priority"
          >
            <Icon name="Flag" size={12} className={priorityIconColor(task.priority)} />
            {task.priority !== 'NONE' && (
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {humanizeStatus(task.priority)}
              </span>
            )}
            <select
              aria-label="Priority"
              value={task.priority}
              onChange={(e) => onChangePriority(e.target.value as TaskPriority)}
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              <option value="NONE">None</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </select>
          </button>
          {pendingField === 'priority' && <Spinner size="sm" />}

          <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">
            {task.title}
          </span>

          <div className="flex shrink-0 items-center gap-2" data-stop-row>
            {assignees.length > 0 ? (
              <span
                className="flex -space-x-1.5"
                title={assignees.map((u) => `${u.firstName} ${u.lastName}`).join(', ')}
              >
                {assignees.slice(0, 3).map((u) => (
                  <Avatar
                    key={u.uuid}
                    name={`${u.firstName} ${u.lastName}`}
                    src={u.avatarUrl}
                    size="sm"
                  />
                ))}
                {assignees.length > 3 && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-2xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    +{assignees.length - 3}
                  </span>
                )}
              </span>
            ) : (
              <span className="text-xs text-slate-400 dark:text-slate-500">—</span>
            )}

            <div
              className="flex items-center gap-1 text-xs"
              onClick={(e) => e.stopPropagation()}
            >
              <Icon
                name="Calendar"
                size={12}
                className={dueDateIconColor(task.dueDate)}
              />
              <DateField
                value={task.dueDate}
                onChange={onChangeDueDate}
                placeholder="—"
                valueClassName={dueDateTextColor(task.dueDate)}
                ariaLabel="Due date"
              />
              {pendingField === 'dueDate' && <Spinner size="sm" />}
            </div>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="font-mono text-slate-500 dark:text-slate-400">{taskKey}</span>
          {project?.name && (
            <span className="min-w-0 truncate">
              <span aria-hidden>·</span>{' '}
              <span className="text-slate-600 dark:text-slate-300">{project.name}</span>
            </span>
          )}
          {(tracked > 0 || estimate > 0) && (
            <span className="shrink-0">
              <span aria-hidden>·</span>{' '}
              {estimate > 0
                ? `${formatDuration(tracked)} / ${formatDuration(estimate)}`
                : `${formatDuration(tracked)} tracked`}
            </span>
          )}
          {subtaskCount > 0 && (
            <span className="shrink-0">
              <span aria-hidden>·</span> {subtaskCount} subtask{subtaskCount === 1 ? '' : 's'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export const TaskFeedRow = memo(TaskFeedRowImpl);

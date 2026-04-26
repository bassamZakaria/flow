import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Task } from '@/core/types/domain';
import { Badge } from '../../primitives/badge';
import { Avatar } from '../../primitives/avatar';
import { TaskTypeIcon } from '../shared/task-type-icon';
import { displayStatus, formatDate, formatTaskNumber, getTaskWarnings } from '@/core/utils/formatters';
import { InlineTimerButton } from '@/ui/composites/shared/inline-timer-button';
import { AlertTriangle, Calendar, ClipboardCopy, Copy, GripVertical, Hash, Layers, Link as LinkIcon, Repeat, Trash2, Zap } from 'lucide-react';
import { useCallback, useState } from 'react';
import { ContextMenu, ContextMenuItem } from '../shared/context-menu';
import { useUpdateTask, useCreateTask, useConvertToEpic } from '@/core/hooks/use-tasks';
import { useToast } from '@/ui/composites/shared/toast';
import { LifecycleChip } from '../task/lifecycle-chip';
import { useWorkspacePermissions } from '@/core/hooks/use-permissions';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import { useAuth } from '@/core/hooks/use-auth';
import { PermissionKey } from '@/core/types/permission';

interface Props {
  task: Task;
  projectKey: string;
  onClick?: () => void;
}

export function TaskCard({ task, projectKey, onClick }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.uuid,
    data: { type: 'task', task },
  });

  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const updateTask = useUpdateTask();
  const createTask = useCreateTask();
  const convertToEpic = useConvertToEpic();
  const { success } = useToast();
  const { workspace } = useCurrentWorkspace();
  const { user } = useAuth();
  const { data: wsMembers } = useWorkspaceMembers(workspace?.uuid);
  const currentMember = wsMembers?.find((m) => m.user?.uuid === user?.uuid);
  const { can } = useWorkspacePermissions(workspace?.uuid, currentMember?.role);
  const canDelete = can(PermissionKey.TasksDelete);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY });
  }, []);

  function buildContextMenuItems(): ContextMenuItem[] {
    const taskKey = formatTaskNumber(projectKey, task.taskNumber);
    return [
      {
        label: `Copy key (${taskKey})`,
        icon: <ClipboardCopy size={14} />,
        onClick: () => { void navigator.clipboard.writeText(taskKey); success('Copied to clipboard'); },
      },
      {
        label: 'Copy link',
        icon: <LinkIcon size={14} />,
        onClick: () => {
          const url = `${window.location.origin}${window.location.pathname}?task=${task.uuid}`;
          void navigator.clipboard.writeText(url);
          success('Link copied to clipboard');
        },
      },
      {
        label: 'Copy ID',
        icon: <Hash size={14} />,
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
        icon: <Zap size={14} />,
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
        disabled: !canDelete,
        title: !canDelete ? "You don't have permission to do this." : undefined,
        onClick: () => updateTask.mutate({ uuid: task.uuid, patch: { overallStatus: 'CANCELLED' } as Parameters<typeof updateTask.mutate>[0]['patch'] }),
      },
    ];
  }

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <>
    <div
      ref={setNodeRef}
      style={style}
      data-cy="task-card"
      className="group relative cursor-pointer overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm ring-1 ring-transparent transition-[box-shadow,border-color,transform] hover:-translate-y-px hover:border-slate-300 hover:shadow-md hover:ring-slate-200/70 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-600 dark:hover:ring-slate-700/50"
      onClick={onClick}
      onContextMenu={handleContextMenu}
    >
      {/* Priority accent bar */}
      {task.priority !== 'NONE' && task.priority != null && (
        <span
          className={`absolute inset-y-0 left-0 w-[3px] ${
            task.priority === 'URGENT' ? 'bg-red-500' :
            task.priority === 'HIGH'   ? 'bg-orange-500' :
            task.priority === 'MEDIUM' ? 'bg-yellow-500' :
            'bg-blue-400'
          }`}
          aria-hidden
        />
      )}
      <div className="px-3 py-2.5 pl-[13px]">
        {/* Title row */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="line-clamp-2 text-sm font-medium leading-snug text-slate-900 dark:text-slate-100">
              {task.title}
            </div>
          </div>
          <button
            className="shrink-0 cursor-grab text-slate-300 opacity-0 transition-opacity group-hover:opacity-100 active:cursor-grabbing dark:text-slate-600"
            {...attributes}
            {...listeners}
            onClick={(e) => e.stopPropagation()}
            aria-label="Drag handle"
          >
            <GripVertical size={14} />
          </button>
        </div>

        {/* Metadata row */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <TaskTypeIcon type={task.type} size={13} />
          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-px font-mono text-[11px] font-medium text-slate-500 dark:bg-slate-700/60 dark:text-slate-400">
            {formatTaskNumber(projectKey, task.taskNumber)}
          </span>
          <Badge dot tone={displayStatus(task).color} className="shrink-0">{displayStatus(task).label}</Badge>
          {task.currentPhase && (
            <LifecycleChip
              phase={task.currentPhase}
              step={task.currentLifecycleStep}
              size="sm"
            />
          )}
          {getTaskWarnings(task).map((w) => (
            <span key={w.key} className="shrink-0" title={w.label}>
              <AlertTriangle size={12} className="text-amber-500" />
            </span>
          ))}
        </div>

        {/* Footer row */}
        <div className="mt-2 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
            {task.dueDate && (
              <span className="flex shrink-0 items-center gap-1" title="Due date">
                <Calendar size={11} />{formatDate(task.dueDate)}
              </span>
            )}
            {(task.subtaskCount ?? 0) > 0 && (
              <span className="flex shrink-0 items-center gap-1" title="Subtasks">
                <Layers size={11} />{task.subtaskCount}
              </span>
            )}
            {task.recurrence && (
              <span className="flex shrink-0 items-center" title="Recurring task">
                <Repeat size={11} />
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {(task.assignees ?? (task.assignee ? [task.assignee] : [])).length > 0 && (
              <div className="flex -space-x-1.5">
                {(task.assignees ?? (task.assignee ? [task.assignee] : [])).slice(0, 3).map((u) => (
                  <div key={u.uuid} className="ring-2 ring-white dark:ring-slate-800 rounded-full">
                    <Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatarUrl} size="sm" />
                  </div>
                ))}
                {(task.assignees ?? []).length > 3 && (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-[10px] font-medium text-slate-600 ring-2 ring-white dark:bg-slate-600 dark:text-slate-300 dark:ring-slate-800">
                    +{(task.assignees ?? []).length - 3}
                  </span>
                )}
              </div>
            )}
            <InlineTimerButton taskUuid={task.uuid} size="xs" />
          </div>
        </div>
      </div>
    </div>
    {contextMenu && (
      <ContextMenu
        items={buildContextMenuItems()}
        position={contextMenu}
        onClose={() => setContextMenu(null)}
      />
    )}
    </>
  );
}

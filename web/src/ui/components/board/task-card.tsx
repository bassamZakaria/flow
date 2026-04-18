import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Task } from '@/core/types/domain';
import { Badge } from '../shared/badge';
import { Avatar } from '../shared/avatar';
import { displayStatus, formatDate, formatTaskNumber, getTaskWarnings, humanizeStatus, priorityColor } from '@/core/utils/formatters';
import { ClipboardCopy, Copy, GripVertical, Layers, Trash2, Zap } from 'lucide-react';
import { useCallback, useState } from 'react';
import { ContextMenu, ContextMenuItem } from '../shared/context-menu';
import { useUpdateTask, useCreateTask, useConvertToEpic } from '@/core/hooks/use-tasks';
import { useToast } from '@/ui/components/shared/toast';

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
      className="group cursor-pointer rounded-md border border-slate-200 bg-white p-3 shadow-sm hover:border-brand-500 hover:shadow dark:border-slate-700 dark:bg-slate-800 dark:hover:border-brand-400"
      onClick={onClick}
      onContextMenu={handleContextMenu}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <span className="font-mono shrink-0">{formatTaskNumber(projectKey, task.taskNumber)}</span>
            <Badge tone={priorityColor(task.priority)}>{humanizeStatus(task.priority)}</Badge>
            <Badge tone={displayStatus(task).color}>{displayStatus(task).label}</Badge>
          </div>
          <div className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">{task.title}</div>
          {getTaskWarnings(task).length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {getTaskWarnings(task).map((w) => (
                <Badge key={w.key} tone={w.color}>{w.label}</Badge>
              ))}
            </div>
          )}
        </div>
        <button
          className="cursor-grab text-slate-300 opacity-0 transition-opacity group-hover:opacity-100 active:cursor-grabbing"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          aria-label="Drag handle"
        >
          <GripVertical size={16} />
        </button>
      </div>

      <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <span>{task.type}</span>
          {task.dueDate && <span>Due {formatDate(task.dueDate)}</span>}
          {(task.subtaskCount ?? 0) > 0 && (
            <span className="flex items-center gap-1 text-brand-500">
              <Layers size={12} /> {task.subtaskCount}
            </span>
          )}
        </div>
        {(task.assignees ?? (task.assignee ? [task.assignee] : [])).length > 0 && (
          <div className="flex -space-x-1.5">
            {(task.assignees ?? (task.assignee ? [task.assignee] : [])).slice(0, 3).map((u) => (
              <Avatar
                key={u.uuid}
                name={`${u.firstName} ${u.lastName}`}
                src={u.avatarUrl}
                size="sm"
              />
            ))}
            {(task.assignees ?? []).length > 3 && (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-[10px] font-medium text-slate-600 dark:bg-slate-600 dark:text-slate-300">
                +{(task.assignees ?? []).length - 3}
              </span>
            )}
          </div>
        )}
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

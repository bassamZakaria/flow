import { WorkflowStatus, type Workflow } from '@/core/types/workflow';
import { Badge } from '@/ui/primitives/badge';
import { Menu, MenuItem, MenuSeparator } from '@/ui/primitives/menu';
import { Icon } from '@/ui/atoms/icon';

interface Props {
  workflow: Workflow;
  onClick: () => void;
  onToggleStatus?: (next: WorkflowStatus) => void;
  onDelete?: () => void;
}

export function WorkflowCard({ workflow, onClick, onToggleStatus, onDelete }: Props) {
  const isActive = workflow.status === WorkflowStatus.Active;
  const showMenu = !!onToggleStatus || !!onDelete;
  return (
    <div
      data-cy={`workflow-card-${workflow.uuid}`}
      className="group relative flex h-32 w-full flex-col gap-2 rounded-lg border border-slate-200 bg-white p-4 text-left transition-shadow hover:shadow-md dark:border-slate-700 dark:bg-slate-800"
    >
      <button
        type="button"
        onClick={onClick}
        className="absolute inset-0 rounded-lg"
        aria-label={`Open workflow ${workflow.name}`}
      />
      <div className="pointer-events-none relative flex items-center gap-2">
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: workflow.color }} aria-hidden />
        <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">{workflow.name}</span>
        {workflow.isSystem && (
          <Badge tone="bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300" className="text-[10px]">System</Badge>
        )}
      </div>
      {workflow.description && (
        <p className="pointer-events-none relative line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{workflow.description}</p>
      )}
      <div className="pointer-events-none relative mt-auto flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
        <span>{isActive ? 'Active' : 'Inactive'}</span>
        {workflow.currentVersion && <span>v{workflow.currentVersion.versionNumber}</span>}
      </div>
      {showMenu && (
        <div
          className="absolute right-2 top-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
          onClick={(e) => e.stopPropagation()}
        >
          <Menu
            align="end"
            trigger={
              <button
                type="button"
                aria-label="Workflow actions"
                data-cy={`workflow-card-menu-${workflow.uuid}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
              >
                <Icon name="MoreHorizontal" size="sm" />
              </button>
            }
          >
            {onToggleStatus && (
              <MenuItem
                icon={isActive ? 'PauseCircle' : 'PlayCircle'}
                onClick={() => onToggleStatus(isActive ? WorkflowStatus.Inactive : WorkflowStatus.Active)}
              >
                {isActive ? 'Deactivate' : 'Activate'}
              </MenuItem>
            )}
            {onDelete && !workflow.isSystem && (
              <>
                <MenuSeparator />
                <MenuItem icon="Trash2" danger onClick={onDelete}>
                  Delete
                </MenuItem>
              </>
            )}
          </Menu>
        </div>
      )}
    </div>
  );
}

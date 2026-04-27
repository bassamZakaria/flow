import type { Workflow } from '@/core/types/workflow';
import { Button } from '@/ui/primitives/button';
import { Badge } from '@/ui/primitives/badge';
import { Icon } from '@/ui/atoms/icon';

interface Props {
  workflow: Workflow;
  onClick: () => void;
  onMenuClick?: (e: React.MouseEvent) => void;
}

export function WorkflowCard({ workflow, onClick, onMenuClick }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-cy={`workflow-card-${workflow.uuid}`}
      className="group relative flex h-32 w-full flex-col gap-2 rounded-lg border border-slate-200 bg-white p-4 text-left transition-shadow hover:shadow-md dark:border-slate-700 dark:bg-slate-800"
    >
      <div className="flex items-center gap-2">
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: workflow.color }} aria-hidden />
        <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">{workflow.name}</span>
        {workflow.isSystem && (
          <Badge tone="bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300" className="ml-auto text-[10px]">System</Badge>
        )}
      </div>
      {workflow.description && (
        <p className="line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{workflow.description}</p>
      )}
      <div className="mt-auto flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
        <span>{workflow.status === 'ACTIVE' ? 'Active' : 'Inactive'}</span>
        {workflow.currentVersion && <span>v{workflow.currentVersion.versionNumber}</span>}
      </div>
      {onMenuClick && (
        <Button
          variant="ghost" size="sm"
          onClick={(e) => { e.stopPropagation(); onMenuClick(e); }}
          aria-label="Workflow actions"
          className="absolute right-2 top-2 opacity-0 transition-opacity group-hover:opacity-100"
        >
          <Icon name="MoreHorizontal" size="sm" />
        </Button>
      )}
    </button>
  );
}

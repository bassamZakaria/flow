import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Icon } from '@/ui/atoms';
import type { SquadNodeData, RootNodeData } from './tree-layout';

interface SquadNodeProps extends NodeProps {
  data: SquadNodeData;
}

export function SquadNodeView({ data, selected }: SquadNodeProps) {
  const { squad, expanded, hasChildren } = data;
  return (
    <div
      className={`group rounded-lg border bg-white dark:bg-slate-800 shadow-sm transition-all ${
        selected
          ? 'border-brand ring-2 ring-brand/40 dark:border-brand-400'
          : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
      }`}
      style={{ width: 260 }}
      data-node-kind="squad"
      data-squad-uuid={squad.uuid}
    >
      <Handle type="target" position={Position.Top} className="!bg-slate-300 dark:!bg-slate-600" />
      <div className="flex items-center gap-2.5 p-3">
        <button
          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 shrink-0"
          data-toggle-expand="true"
          aria-label={expanded ? 'Collapse' : 'Expand'}
          title={hasChildren || squad.memberCount > 0 ? (expanded ? 'Collapse' : 'Expand') : 'No children'}
        >
          {expanded ? <Icon name="ChevronDown" size="sm" /> : <Icon name="ChevronRight" size="sm" />}
        </button>
        <div
          className="h-8 w-8 rounded-md flex items-center justify-center text-white text-xs font-bold shrink-0"
          style={{ backgroundColor: squad.color }}
        >
          {squad.name.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            {squad.name}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            <Icon name="Users2" size={10} />
            <span>{squad.memberCount}</span>
            {hasChildren && !expanded && (
              <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                +sub-squads
              </span>
            )}
          </div>
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} className="!bg-slate-300 dark:!bg-slate-600" />
    </div>
  );
}

interface RootNodeProps extends NodeProps {
  data: RootNodeData;
}

export function SquadRootNodeView({ data }: RootNodeProps) {
  return (
    <div
      className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700 shadow-sm dark:border-slate-600 dark:bg-slate-800/50 dark:text-slate-200 flex items-center gap-2"
      style={{ width: 220 }}
      data-node-kind="root"
    >
      <Icon name="Building2" size="sm" className="text-slate-400" />
      <span className="truncate">{data.workspaceName}</span>
      <Handle type="source" position={Position.Bottom} className="!bg-slate-300 dark:!bg-slate-600" />
    </div>
  );
}

import { Icon, type IconName } from '@/ui/atoms';

export type GroupByMode = 'none' | 'repo' | 'org';

interface Option {
  key: GroupByMode;
  label: string;
  icon: IconName;
}

const OPTIONS: Option[] = [
  { key: 'none', label: 'Flat', icon: 'List' },
  { key: 'repo', label: 'By repo', icon: 'GitBranch' },
  { key: 'org', label: 'By org', icon: 'Building2' },
];

interface OrganizeBarProps {
  groupBy: GroupByMode;
  onGroupByChange: (next: GroupByMode) => void;
  groupCount: number;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}

export function OrganizeBar({
  groupBy,
  onGroupByChange,
  groupCount,
  onExpandAll,
  onCollapseAll,
}: OrganizeBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div
        role="radiogroup"
        aria-label="Group pull requests by"
        className="inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800"
      >
        {OPTIONS.map((opt) => {
          const active = groupBy === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onGroupByChange(opt.key)}
              className={
                'inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ' +
                (active
                  ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700/50')
              }
            >
              <Icon name={opt.icon} size="xs" />
              {opt.label}
            </button>
          );
        })}
      </div>
      {groupBy !== 'none' && groupCount > 1 && (
        <div className="flex items-center gap-3 text-xs">
          <button
            type="button"
            onClick={onExpandAll}
            className="text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
          >
            Expand all
          </button>
          <button
            type="button"
            onClick={onCollapseAll}
            className="text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
          >
            Collapse all
          </button>
        </div>
      )}
    </div>
  );
}

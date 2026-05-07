import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Icon } from '@/ui/atoms';
import { Badge } from '@/ui/primitives';
import { CategorizedPr, PrCategory } from '@/core/types/github';
import { tokens } from '@/ui/tokens';
import type { PrPriority } from '@/core/utils/pr-meta-store';
import type { LinkedTaskSummary } from '@/core/api/endpoints/pull-requests.api';
import { PrRow } from './pr-row';
import type { User } from '@/core/types/domain';

export interface PrGroupProps {
  id: string;
  /** Display label — repo full name or org login. */
  label: string;
  kind: 'repo' | 'org';
  items: CategorizedPr[];
  collapsed: boolean;
  onToggle: (id: string) => void;
  /** When kind === 'org', how many distinct repos contributed PRs. */
  repoCount?: number;
  /** When true, rows render a drag handle and the group hosts a
   *  SortableContext for them. */
  draggable?: boolean;
  getPriority: (item: CategorizedPr) => PrPriority;
  onPriorityChange: (item: CategorizedPr, next: PrPriority) => void;
  getLinkedTasks: (item: CategorizedPr) => LinkedTaskSummary[] | undefined;
  onLinkClick: (item: CategorizedPr) => void;
  githubMemberMap?: Map<string, User>;
}

const COUNT_TONE: Record<PrCategory, string> = {
  draft: tokens.tone.neutral,
  ready: tokens.tone.success,
  changes_requested: tokens.tone.warning,
  approved: tokens.tone.info,
};

const COUNT_LABEL: Record<PrCategory, string> = {
  draft: 'D',
  ready: 'R',
  changes_requested: 'C',
  approved: 'A',
};

const COUNT_TOOLTIP: Record<PrCategory, string> = {
  draft: 'Draft',
  ready: 'Ready for review',
  changes_requested: 'Changes requested',
  approved: 'Approved',
};

function counts(items: CategorizedPr[]): Record<PrCategory, number> {
  const acc: Record<PrCategory, number> = { draft: 0, ready: 0, changes_requested: 0, approved: 0 };
  for (const item of items) acc[item.category] += 1;
  return acc;
}

function rowId(item: CategorizedPr): string {
  return `${item.repo}#${item.pr.number}`;
}

export function PrGroup({
  id,
  label,
  kind,
  items,
  collapsed,
  onToggle,
  repoCount,
  draggable = false,
  getPriority,
  onPriorityChange,
  getLinkedTasks,
  onLinkClick,
  githubMemberMap,
}: PrGroupProps) {
  const c = counts(items);
  const orderedKeys: PrCategory[] = ['draft', 'ready', 'changes_requested', 'approved'];
  const sortableIds = items.map(rowId);

  const body = (
    <div
      id={`pr-group-body-${id}`}
      className="space-y-2 border-t border-slate-200 p-3 dark:border-slate-700"
    >
      {items.map((item) => (
        <PrRow
          key={rowId(item)}
          item={item}
          draggable={draggable}
          priority={getPriority(item)}
          onPriorityChange={(next) => onPriorityChange(item, next)}
          linkedTasks={getLinkedTasks(item)}
          onLinkClick={() => onLinkClick(item)}
          githubMemberMap={githubMemberMap}
        />
      ))}
    </div>
  );

  return (
    <section className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/40">
      <button
        type="button"
        onClick={() => onToggle(id)}
        aria-expanded={!collapsed}
        aria-controls={`pr-group-body-${id}`}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-700/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 rounded-lg"
      >
        <Icon
          name={collapsed ? 'ChevronRight' : 'ChevronDown'}
          size="sm"
          className="text-slate-400"
        />
        <Icon
          name={kind === 'org' ? 'Building2' : 'GitBranch'}
          size="sm"
          className={kind === 'org' ? 'text-sky-500 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {label}
            </span>
            <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
              {items.length} {items.length === 1 ? 'PR' : 'PRs'}
              {kind === 'org' && repoCount != null && (
                <> · {repoCount} {repoCount === 1 ? 'repo' : 'repos'}</>
              )}
            </span>
          </div>
        </div>
        <div className="hidden gap-1 sm:flex">
          {orderedKeys.map((k) =>
            c[k] > 0 ? (
              <Badge key={k} tone={COUNT_TONE[k]} title={COUNT_TOOLTIP[k]}>
                {COUNT_LABEL[k]} {c[k]}
              </Badge>
            ) : null,
          )}
        </div>
      </button>
      {!collapsed && (
        draggable ? (
          <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
            {body}
          </SortableContext>
        ) : (
          body
        )
      )}
    </section>
  );
}

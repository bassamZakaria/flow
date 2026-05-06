import { Card } from '@/ui/primitives';
import { Icon, type IconName } from '@/ui/atoms';
import { CategorizedPr, PrCategory } from '@/core/types/github';

interface SummaryCardsProps {
  prs: CategorizedPr[];
  totalRepos: number;
  failedRepos: number;
  activeCategory: PrCategory | 'all';
  onSelectCategory: (category: PrCategory | 'all') => void;
}

interface BucketDef {
  key: PrCategory | 'all';
  label: string;
  icon: IconName;
  tone: string;
}

const BUCKETS: BucketDef[] = [
  { key: 'all', label: 'All open', icon: 'GitPullRequest', tone: 'text-slate-600 dark:text-slate-300' },
  { key: 'draft', label: 'Drafts', icon: 'FileEdit', tone: 'text-slate-500 dark:text-slate-400' },
  { key: 'ready', label: 'Ready for review', icon: 'CircleDot', tone: 'text-emerald-600 dark:text-emerald-400' },
  { key: 'changes_requested', label: 'Changes requested', icon: 'AlertCircle', tone: 'text-amber-600 dark:text-amber-400' },
  { key: 'approved', label: 'Approved', icon: 'CheckCircle2', tone: 'text-sky-600 dark:text-sky-400' },
];

function countFor(prs: CategorizedPr[], key: PrCategory | 'all'): number {
  if (key === 'all') return prs.length;
  return prs.reduce((acc, p) => (p.category === key ? acc + 1 : acc), 0);
}

export function SummaryCards({ prs, totalRepos, failedRepos, activeCategory, onSelectCategory }: SummaryCardsProps) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {BUCKETS.map((b) => {
          const isActive = activeCategory === b.key;
          const count = countFor(prs, b.key);
          return (
            <button
              key={b.key}
              type="button"
              onClick={() => onSelectCategory(b.key)}
              aria-pressed={isActive}
              className={
                'group flex items-center gap-3 rounded-lg border px-4 py-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ' +
                (isActive
                  ? 'border-brand-300 bg-brand-50/80 dark:border-brand-400/60 dark:bg-brand-500/10'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-600 dark:hover:bg-slate-700/50')
              }
            >
              <Icon name={b.icon} size="md" className={b.tone} />
              <div className="min-w-0 flex-1">
                <div className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 truncate">
                  {b.label}
                </div>
                <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{count}</div>
              </div>
            </button>
          );
        })}
      </div>
      <Card className="flex items-center justify-between gap-3 px-4 py-2 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <Icon name="Database" size="sm" />
          {totalRepos} {totalRepos === 1 ? 'repo' : 'repos'} configured
        </span>
        {failedRepos > 0 && (
          <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
            <Icon name="AlertTriangle" size="sm" />
            {failedRepos} failed to load — check token + repo name
          </span>
        )}
      </Card>
    </div>
  );
}

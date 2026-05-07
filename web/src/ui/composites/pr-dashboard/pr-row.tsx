import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Avatar, Badge, Card } from '@/ui/primitives';
import { Icon, type IconName } from '@/ui/atoms';
import { CategorizedPr, PrCategory } from '@/core/types/github';
import { tokens } from '@/ui/tokens';
import type { User } from '@/core/types/domain';
import type { PrPriority } from '@/core/utils/pr-meta-store';
import { PrPriorityChip } from './pr-priority-chip';
import type { LinkedTaskSummary } from '@/core/api/endpoints/pull-requests.api';

interface PrRowProps {
  item: CategorizedPr;
  /** When false, the drag handle and DnD wiring are inert. */
  draggable?: boolean;
  priority: PrPriority;
  onPriorityChange: (next: PrPriority) => void;
  /** Tasks already linked to this PR in the user's workspace. */
  linkedTasks?: LinkedTaskSummary[];
  onLinkClick: () => void;
  /** Lower-cased GitHub login → matched Flow member. When omitted the row
   *  falls back to rendering the raw `@author` from GitHub. */
  githubMemberMap?: Map<string, User>;
}

interface CategoryStyle {
  label: string;
  icon: IconName;
  tone: string;
}

const CATEGORY_STYLE: Record<PrCategory, CategoryStyle> = {
  draft: { label: 'Draft', icon: 'FileEdit', tone: tokens.tone.neutral },
  ready: { label: 'Ready', icon: 'CircleDot', tone: tokens.tone.success },
  changes_requested: { label: 'Changes requested', icon: 'AlertCircle', tone: tokens.tone.warning },
  approved: { label: 'Approved', icon: 'CheckCircle2', tone: tokens.tone.info },
};

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  const diffMs = Date.now() - then;
  const minutes = Math.round(diffMs / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.round(days / 30);
  return `${months}mo ago`;
}

export function PrRow({
  item,
  draggable = false,
  priority,
  onPriorityChange,
  linkedTasks,
  onLinkClick,
  githubMemberMap,
}: PrRowProps) {
  const { pr, category, repo } = item;
  const style = CATEGORY_STYLE[category];
  const sortableId = `${repo}#${pr.number}`;

  const matched =
    pr.user?.login && githubMemberMap
      ? githubMemberMap.get(pr.user.login.toLowerCase())
      : undefined;

  const avatarSrc = matched?.avatarUrl ?? pr.user?.avatar_url;
  const avatarName = matched
    ? `${matched.firstName} ${matched.lastName}`.trim()
    : pr.user?.login ?? 'unknown';

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: sortableId, disabled: !draggable });

  const dragStyle = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : undefined,
  };

  return (
    <div ref={setNodeRef} style={dragStyle}>
      <Card
        className={`flex items-center gap-3 px-3 py-3 hover:border-slate-300 dark:hover:border-slate-600 ${
          isDragging ? 'shadow-lg' : ''
        }`}
      >
        {draggable && (
          <button
            type="button"
            aria-label="Drag to reorder"
            {...attributes}
            {...listeners}
            className="-ml-1 flex h-6 w-4 shrink-0 cursor-grab items-center justify-center text-slate-300 hover:text-slate-500 active:cursor-grabbing dark:text-slate-600 dark:hover:text-slate-400"
          >
            <Icon name="GripVertical" size="sm" />
          </button>
        )}
        <Avatar src={avatarSrc} name={avatarName} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">{repo}</span>
            <span className="text-xs text-slate-400 dark:text-slate-500">#{pr.number}</span>
            {linkedTasks && linkedTasks.length > 0 && (
              <span className="flex flex-wrap gap-1">
                {linkedTasks.slice(0, 3).map((t) => (
                  <Badge
                    key={t.uuid}
                    tone="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    title={t.title}
                  >
                    <span className="inline-flex items-center gap-1">
                      <Icon name="Link2" size="xs" />
                      {t.projectKey}-{t.taskNumber}
                    </span>
                  </Badge>
                ))}
                {linkedTasks.length > 3 && (
                  <Badge tone="bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    +{linkedTasks.length - 3}
                  </Badge>
                )}
              </span>
            )}
          </div>
          <a
            href={pr.html_url}
            target="_blank"
            rel="noreferrer"
            className="block truncate text-sm font-medium text-slate-900 hover:text-brand-600 hover:underline dark:text-slate-100 dark:hover:text-brand-300"
          >
            {pr.title}
          </a>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Icon name="GitBranch" size="xs" />
              {pr.head.ref}
            </span>
            <span>{relativeTime(pr.updated_at)}</span>
            {pr.user && (
              <span
                className={
                  matched
                    ? 'inline-flex items-center gap-1 text-slate-700 dark:text-slate-300'
                    : undefined
                }
                title={matched ? `@${pr.user.login}` : undefined}
              >
                by{' '}
                {matched ? (
                  <span className="font-medium">
                    {matched.firstName} {matched.lastName}
                  </span>
                ) : (
                  <>@{pr.user.login}</>
                )}
              </span>
            )}
            {pr.comments > 0 && (
              <span className="inline-flex items-center gap-1">
                <Icon name="MessageSquare" size="xs" />
                {pr.comments}
              </span>
            )}
            {pr.requested_reviewers.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <Icon name="UserCheck" size="xs" />
                {pr.requested_reviewers.length} requested
              </span>
            )}
          </div>
        </div>
        <PrPriorityChip value={priority} onChange={onPriorityChange} />
        <button
          type="button"
          onClick={onLinkClick}
          aria-label="Link to a task"
          title="Link task"
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2 text-xs font-medium text-slate-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 dark:border-slate-700 dark:text-slate-300 dark:hover:border-brand-500/50 dark:hover:bg-brand-500/10 dark:hover:text-brand-300"
        >
          <Icon name="Link2" size="xs" />
          Link
        </button>
        <Badge tone={style.tone} dot>
          <span className="inline-flex items-center gap-1">
            <Icon name={style.icon} size="xs" />
            {style.label}
          </span>
        </Badge>
      </Card>
    </div>
  );
}

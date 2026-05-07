import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import clsx from 'clsx';
import { Icon } from '@/ui/atoms';
import { Tooltip } from '@/ui/primitives';
import type { CategorizedPr } from '@/core/types/github';

export interface PlanRailPrRowProps {
  item: CategorizedPr;
  /** UUID of an existing task already linked to this PR's URL, if any. */
  linkedTaskUuid?: string | null;
}

export function PlanRailPrRow({ item, linkedTaskUuid }: PlanRailPrRowProps) {
  const id = `pr:${item.pr.html_url}`;
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id,
    data: {
      kind: 'pr',
      prUrl: item.pr.html_url,
      prTitle: item.pr.title,
      prNumber: item.pr.number,
      linkedTaskUuid: linkedTaskUuid ?? null,
    },
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      {...attributes}
      {...listeners}
      aria-roledescription="draggable"
      aria-label={`Drag PR #${item.pr.number} ${item.pr.title} to today`}
      className={clsx(
        'flex cursor-grab items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-sm shadow-sm transition-colors',
        'hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600',
        isDragging && 'opacity-50',
      )}
    >
      <Icon name="GitPullRequest" size="sm" className="text-slate-400" />
      <span className="shrink-0 font-mono text-xs text-slate-500 dark:text-slate-400">
        #{item.pr.number}
      </span>
      <span className="min-w-0 flex-1 truncate">{item.pr.title}</span>
      {linkedTaskUuid && (
        <Tooltip label="Linked to a task">
          <span className="inline-flex">
            <Icon name="Link" size="xs" className="text-emerald-500" />
          </span>
        </Tooltip>
      )}
    </li>
  );
}

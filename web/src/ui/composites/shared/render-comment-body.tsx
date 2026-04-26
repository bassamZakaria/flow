import { Fragment, type ReactNode } from 'react';

const MENTION_RE = /@\[([^\]]+)\]\(([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\)/gi;

/**
 * Renders a comment body with `@[Name](uuid)` tokens converted into small
 * mention chips. All other content is emitted verbatim. Preserves newlines
 * via `whitespace-pre-wrap` on the caller's container.
 */
export function renderCommentBody(body: string): ReactNode[] {
  if (!body) return [];
  const parts: ReactNode[] = [];
  let last = 0;
  let idx = 0;
  for (const m of body.matchAll(MENTION_RE)) {
    const start = m.index ?? 0;
    if (start > last) parts.push(<Fragment key={`t-${idx++}`}>{body.slice(last, start)}</Fragment>);
    const name = m[1];
    parts.push(
      <span
        key={`m-${idx++}`}
        className="inline-flex items-center gap-0.5 rounded bg-brand-50 px-1 py-px text-xs font-medium text-brand-700 dark:bg-brand-500/10 dark:text-brand-300"
      >
        @{name}
      </span>,
    );
    last = start + m[0].length;
  }
  if (last < body.length) parts.push(<Fragment key={`t-${idx++}`}>{body.slice(last)}</Fragment>);
  return parts;
}

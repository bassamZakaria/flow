import { useMemo } from 'react';
import { marked, Marked } from 'marked';
import { escapeHtml, sanitizeHtml } from '@/core/utils/sanitize';

interface MarkdownProps {
  content: string;
  className?: string;
}

marked.setOptions({ gfm: true, breaks: true });

function preprocess(md: string): string {
  // Escape user-controlled label/id before they land in HTML attributes —
  // otherwise a label like `" onmouseover="alert(1)` breaks out of the attr.
  return md.replace(/@\[([^\]]+)\]\(user:([^)]+)\)/g, (_m, label: string, id: string) => {
    const safeLabel = escapeHtml(label);
    const safeId = escapeHtml(id);
    return `<span data-type="mention" data-id="${safeId}" data-label="${safeLabel}">@${safeLabel}</span>`;
  });
}

const renderer = {
  listitem(this: any, token: any) {
    if (token.task) {
      const inner = this.parser.parseInline(token.tokens);
      return `<li data-type="taskItem" data-checked="${!!token.checked}"><label><input type="checkbox" ${token.checked ? 'checked' : ''} disabled/></label><div>${inner}</div></li>`;
    }
    return false; // fall through to default renderer
  },
  list(this: any, token: any) {
    const hasTask = token.items?.some((it: any) => it.task);
    if (hasTask) {
      const body = token.items.map((it: any) => this.listitem(it)).join('');
      return `<ul data-type="taskList">${body}</ul>`;
    }
    return false;
  },
};

export function Markdown({ content, className }: MarkdownProps) {
  const html = useMemo(() => {
    if (!content) return '';
    const instance = new Marked({ gfm: true, breaks: true });
    instance.use({ renderer: renderer as any });
    const rendered = instance.parse(preprocess(content), { async: false }) as string;
    return sanitizeHtml(rendered);
  }, [content]);
  return <div className={`tiptap ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

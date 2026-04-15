import { useMemo } from 'react';

interface MarkdownProps {
  content: string;
  className?: string;
}

export function Markdown({ content, className }: MarkdownProps) {
  const elements = useMemo(() => parseMarkdown(content), [content]);

  return <div className={className}>{elements}</div>;
}

/** Tokenise inline markdown into React nodes. */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  // Pattern order matters: code first, then bold, italic, links
  const regex = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) {
      parts.push(text.slice(last, match.index));
    }

    const m = match[0];
    if (m.startsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}-${idx}`}
          className="rounded bg-slate-100 px-1 py-0.5 text-xs font-mono text-pink-600 dark:bg-slate-700 dark:text-pink-400"
        >
          {m.slice(1, -1)}
        </code>,
      );
    } else if (m.startsWith('**')) {
      parts.push(
        <strong key={`${keyPrefix}-${idx}`}>{m.slice(2, -2)}</strong>,
      );
    } else if (m.startsWith('*')) {
      parts.push(
        <em key={`${keyPrefix}-${idx}`}>{m.slice(1, -1)}</em>,
      );
    } else if (m.startsWith('[')) {
      const linkMatch = /\[([^\]]+)\]\(([^)]+)\)/.exec(m);
      if (linkMatch) {
        parts.push(
          <a
            key={`${keyPrefix}-${idx}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand underline hover:text-brand-600 dark:hover:text-brand-400"
          >
            {linkMatch[1]}
          </a>,
        );
      }
    }

    last = match.index + m.length;
    idx++;
  }

  if (last < text.length) {
    parts.push(text.slice(last));
  }

  return parts;
}

function parseMarkdown(content: string): React.ReactNode[] {
  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trimStart().startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      elements.push(
        <pre
          key={`block-${elements.length}`}
          className="my-2 overflow-x-auto rounded-md bg-slate-100 p-3 text-xs font-mono dark:bg-slate-700"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    // Headers
    const headerMatch = /^(#{1,3})\s+(.+)$/.exec(line);
    if (headerMatch) {
      const level = headerMatch[1].length;
      const text = headerMatch[2];
      const Tag = (`h${level}` as 'h1' | 'h2' | 'h3');
      const sizeClass = level === 1 ? 'text-lg font-bold' : level === 2 ? 'text-base font-semibold' : 'text-sm font-semibold';
      elements.push(
        <Tag key={`block-${elements.length}`} className={`${sizeClass} mt-3 mb-1 text-slate-900 dark:text-white`}>
          {renderInline(text, `h-${elements.length}`)}
        </Tag>,
      );
      i++;
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: React.ReactNode[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*[-*]\s+/, '');
        items.push(
          <li key={`li-${items.length}`}>{renderInline(text, `ul-${elements.length}-${items.length}`)}</li>,
        );
        i++;
      }
      elements.push(
        <ul key={`block-${elements.length}`} className="my-1 ml-5 list-disc space-y-0.5 text-sm">
          {items}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: React.ReactNode[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*\d+\.\s+/, '');
        items.push(
          <li key={`li-${items.length}`}>{renderInline(text, `ol-${elements.length}-${items.length}`)}</li>,
        );
        i++;
      }
      elements.push(
        <ol key={`block-${elements.length}`} className="my-1 ml-5 list-decimal space-y-0.5 text-sm">
          {items}
        </ol>,
      );
      continue;
    }

    // Blank line
    if (line.trim() === '') {
      elements.push(<div key={`block-${elements.length}`} className="h-2" />);
      i++;
      continue;
    }

    // Regular paragraph
    elements.push(
      <p key={`block-${elements.length}`} className="text-sm leading-relaxed">
        {renderInline(line, `p-${elements.length}`)}
      </p>,
    );
    i++;
  }

  return elements;
}

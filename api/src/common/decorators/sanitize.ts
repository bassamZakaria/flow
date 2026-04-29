import { Transform } from 'class-transformer';

// Build the control-char regex from explicit escape sequences so the source
// stays free of literal NUL/control bytes. Keeps `\t`, `\n`, `\r`.
const CONTROL_CHARS = new RegExp(
  '[\\x00-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F]',
  'g',
);

/**
 * Strip ASCII control characters (keeps tab/newline/CR). Applied to every
 * plain-string DTO field by default — protects against header-injection,
 * smuggled NUL bytes in filenames, and stray RTL-override marks.
 */
export function stripControlChars(input: string): string {
  return input.replace(CONTROL_CHARS, '');
}

const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '/': '&#x2F;',
};

/** HTML-attribute / inner-text safe encoding. */
export function escapeHtml(input: string): string {
  return input.replace(/[&<>"'/]/g, (ch) => HTML_ENTITIES[ch]!);
}

/**
 * Block dangerous URL schemes. Returns the parsed URL string if the scheme is
 * http/https/mailto/tel; throws otherwise.
 */
export function assertSafeUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return trimmed;
  CONTROL_CHARS.lastIndex = 0;
  if (CONTROL_CHARS.test(trimmed)) {
    CONTROL_CHARS.lastIndex = 0;
    throw new Error('URL contains control characters');
  }
  CONTROL_CHARS.lastIndex = 0;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid URL');
  }
  const allowed = ['http:', 'https:', 'mailto:', 'tel:'];
  if (!allowed.includes(parsed.protocol)) {
    throw new Error(`URL scheme "${parsed.protocol}" is not allowed`);
  }
  return parsed.toString();
}

const ALLOWED_TAGS = new Set([
  'p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'sub', 'sup',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li',
  'blockquote', 'code', 'pre',
  'a', 'span', 'div',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'hr',
  'img',
]);

const ALLOWED_ATTRS_BY_TAG: Record<string, Set<string>> = {
  a: new Set(['href', 'title', 'rel', 'target']),
  img: new Set(['src', 'alt', 'title', 'width', 'height']),
  span: new Set(['data-type', 'data-id', 'data-label']),
  th: new Set(['colspan', 'rowspan']),
  td: new Set(['colspan', 'rowspan']),
};

function sanitizeAttr(tag: string, name: string, value: string): string | null {
  const allowed = ALLOWED_ATTRS_BY_TAG[tag];
  if (!allowed || !allowed.has(name.toLowerCase())) return null;
  if (name === 'href' || name === 'src') {
    try {
      assertSafeUrl(value);
    } catch {
      return null;
    }
  }
  return escapeHtml(value);
}

/**
 * HTML sanitizer for rich-text fields. Allows a small safe subset of tags;
 * drops <script>/<iframe>/etc. entirely; strips event handlers and unsafe URL
 * schemes from attributes. The frontend should also pipe rendered markdown
 * through DOMPurify — this is the server-side defense.
 */
export function sanitizeHtml(input: string): string {
  if (!input) return '';
  let s = stripControlChars(input);
  s = s.replace(/<\s*(script|style|iframe|object|embed|link|meta)[\s\S]*?<\s*\/\s*\1\s*>/gi, '');
  s = s.replace(/<\s*(script|style|iframe|object|embed|link|meta)[^>]*>/gi, '');

  return s.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g, (full, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return escapeHtml(full);
    if (full.startsWith('</')) return `</${tag}>`;

    const attrs: string[] = [];
    const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*"([^"]*)"|([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*'([^']*)'/g;
    let m: RegExpExecArray | null;
    while ((m = attrRe.exec(rawAttrs)) !== null) {
      const name = (m[1] ?? m[3]).toLowerCase();
      const value = m[2] ?? m[4] ?? '';
      if (name.startsWith('on')) continue;
      const cleaned = sanitizeAttr(tag, name, value);
      if (cleaned !== null) attrs.push(`${name}="${cleaned}"`);
    }
    if (tag === 'a' && attrs.some((a) => a.startsWith('target='))) {
      if (!attrs.some((a) => a.startsWith('rel='))) {
        attrs.push('rel="noopener noreferrer"');
      }
    }
    return `<${tag}${attrs.length ? ' ' + attrs.join(' ') : ''}>`;
  });
}

/** Transformer for plain-string DTO fields. */
export function SanitizeString(opts: { trim?: boolean; maxLength?: number } = {}) {
  const { trim = true, maxLength } = opts;
  return Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    let v = stripControlChars(value);
    if (trim) v = v.trim();
    if (maxLength && v.length > maxLength) v = v.slice(0, maxLength);
    return v;
  });
}

/** Transformer for rich-text/markdown bodies. */
export function SanitizeHtml() {
  return Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    return sanitizeHtml(value);
  });
}

/** Transformer that asserts the value is a safe http(s)/mailto/tel URL. */
export function SanitizeUrl() {
  return Transform(({ value }) => {
    if (typeof value !== 'string' || !value) return value;
    return assertSafeUrl(stripControlChars(value).trim());
  });
}

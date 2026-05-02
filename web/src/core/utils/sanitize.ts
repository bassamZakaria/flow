import DOMPurify from 'dompurify';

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
  return String(input).replace(/[&<>"'/]/g, (ch) => HTML_ENTITIES[ch]!);
}

if (typeof window !== 'undefined') {
  // Defense-in-depth: drop javascript: URLs and force safe rels on target=_blank.
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (!(node instanceof Element)) return;
    if (node.tagName === 'A' || node.tagName === 'AREA') {
      const href = node.getAttribute('href');
      if (href && /^javascript:/i.test(href.trim())) {
        node.removeAttribute('href');
      }
      if (node.hasAttribute('target')) {
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }
    if (node.tagName === 'IMG') {
      const src = node.getAttribute('src');
      if (src && /^javascript:/i.test(src.trim())) {
        node.removeAttribute('src');
      }
    }
  });
}

/** Sanitize untrusted HTML before rendering with `dangerouslySetInnerHTML`. */
export function sanitizeHtml(input: string): string {
  if (!input) return '';
  return DOMPurify.sanitize(input, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ['data-type', 'data-id', 'data-label', 'data-checked', 'target'],
    // Block inline style — prevents `position:fixed; inset:0` overlays and
    // other CSS-only clickjacking/visual-spoof tricks.
    FORBID_TAGS: ['style'],
    FORBID_ATTR: ['style'],
  }) as unknown as string;
}

/** Validate a URL string before placing it in href/src. */
export function isSafeUrl(input: string | null | undefined): boolean {
  if (!input) return false;
  const trimmed = input.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed, window.location.origin);
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol);
  } catch {
    return false;
  }
}

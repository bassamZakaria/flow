/**
 * Extracts user UUIDs from a comment body.
 *
 * The canonical mention form is `@[Display Name](uuid)` — a markdown-style
 * token created by the frontend MentionPicker. The display text is free-form
 * and preserved verbatim in the body; only the UUID is load-bearing.
 *
 * Plain `@handle` patterns are *not* treated as mentions because they'd
 * require a server-side name → user lookup that's ambiguous with duplicates.
 */
const MENTION_RE = /@\[[^\]]+\]\(([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\)/gi;

export function parseMentions(body: string): string[] {
  if (!body) return [];
  const out = new Set<string>();
  for (const m of body.matchAll(MENTION_RE)) {
    out.add(m[1].toLowerCase());
  }
  return Array.from(out);
}

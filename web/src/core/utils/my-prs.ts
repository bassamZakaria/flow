import type { CategorizedPr } from '@/core/types/github';

/**
 * "Mine" for day-planning: I authored it OR a review is requested from me.
 * Drafts authored by others are excluded — they're not actionable yet.
 */
export function isMyPr(item: CategorizedPr, myLogin: string): boolean {
  if (!myLogin) return false;
  const me = myLogin.toLowerCase();
  const author = item.pr.user?.login.toLowerCase() ?? '';
  if (author === me) return true;
  if (item.pr.draft) return false;
  return item.pr.requested_reviewers.some((r) => r.login.toLowerCase() === me);
}

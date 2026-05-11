import type { CategorizedPr, GithubReview } from '@/core/types/github';

/**
 * "Mine" for day-planning: I authored it OR a review is requested from me
 * AND I haven't already approved it. Drafts authored by others are excluded.
 *
 * The approval check matters because GitHub keeps a PR in `requested_reviewers`
 * after a dismissed-then-re-requested approval; without the check the rail
 * surfaces "review please" PRs the user already signed off on.
 */
export function isMyPr(item: CategorizedPr, myLogin: string): boolean {
  if (!myLogin) return false;
  const me = myLogin.toLowerCase();
  const author = item.pr.user?.login.toLowerCase() ?? '';
  if (author === me) return true;
  if (item.pr.draft) return false;
  const requested = item.pr.requested_reviewers.some((r) => r.login.toLowerCase() === me);
  if (!requested) return false;
  return latestAuthoritativeReviewBy(item.reviews, me) !== 'APPROVED';
}

function latestAuthoritativeReviewBy(reviews: GithubReview[], me: string): GithubReview['state'] | null {
  for (let i = reviews.length - 1; i >= 0; i--) {
    const r = reviews[i];
    if (r.user?.login.toLowerCase() !== me) continue;
    if (r.state === 'COMMENTED' || r.state === 'PENDING') continue;
    return r.state;
  }
  return null;
}

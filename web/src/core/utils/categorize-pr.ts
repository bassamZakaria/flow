import { GithubPullRequest, GithubReview, PrCategory } from '@/core/types/github';

const DECISIVE_STATES = new Set(['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED']);

export function categorizePr(pr: GithubPullRequest, reviews: GithubReview[]): PrCategory {
  if (pr.draft) return 'draft';
  const latestByReviewer = new Map<string, GithubReview['state']>();
  for (const review of reviews) {
    if (review.user && DECISIVE_STATES.has(review.state)) latestByReviewer.set(review.user.login, review.state);
  }
  const verdicts = [...latestByReviewer.values()];
  if (verdicts.includes('CHANGES_REQUESTED')) return 'changes_requested';
  const stillRequested = pr.requested_reviewers.length > 0;
  if (verdicts.includes('APPROVED') && !stillRequested) return 'approved';
  return 'ready';
}

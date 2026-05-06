import { GithubPullRequest, GithubReview, PrCategory } from '@/core/types/github';

/**
 * Classify a pull request into the bucket the dashboard renders against:
 * 'draft' | 'ready' | 'changes_requested' | 'approved'
 *
 * --------------------------------------------------------------------------
 * TODO(user): Implement this function.
 *
 * This is the single most opinionated piece of the PR dashboard. It encodes
 * what "needs my attention" means to you. The dashboard's summary cards,
 * filters, and row badges all read from the value you return here.
 *
 * Inputs:
 *   - pr.draft               → boolean, true if the PR is opened as a draft
 *   - pr.requested_reviewers → reviewers GitHub still expects a verdict from
 *   - reviews                → every review submitted on the PR, newest last
 *                              (states: APPROVED | CHANGES_REQUESTED |
 *                               COMMENTED | DISMISSED | PENDING)
 *
 * Common reduction:
 *   GitHub treats only the LATEST non-COMMENTED, non-PENDING review per
 *   reviewer as authoritative — older verdicts are superseded.
 *
 * Decisions you have to make:
 *   1. Does "approved" require ALL requested reviewers to approve, or
 *      just any one?
 *   2. If at least one reviewer says CHANGES_REQUESTED, does that override
 *      other approvals?
 *   3. A PR with zero reviews and zero requested_reviewers — is that
 *      'ready' (waiting for someone to look at it) or some other bucket?
 *
 * Pick a rule, document it in a comment above the function body, and
 * return one of the four PrCategory values.
 *
 * Once you save this file, the dashboard at /pull-requests will start
 * categorizing live data from your repos.
 * --------------------------------------------------------------------------
 */
export function categorizePr(pr: GithubPullRequest, reviews: GithubReview[]): PrCategory {
  // TODO: replace this placeholder with your rule.
  // Returning 'ready' as a safe default so the dashboard renders.
  void reviews;
  if (pr.draft) return 'draft';
  return 'ready';
}

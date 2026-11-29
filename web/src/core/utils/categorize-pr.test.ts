import { describe, expect, it } from 'vitest';
import { categorizePr } from './categorize-pr';
import type { GithubPullRequest, GithubReview } from '@/core/types/github';

const pr = (over: Partial<GithubPullRequest> = {}) => ({ draft: false, requested_reviewers: [], ...over }) as GithubPullRequest;
const review = (login: string, state: GithubReview['state']): GithubReview => ({ id: 1, user: { login } as GithubReview['user'], state, submitted_at: null });

describe('categorizePr', () => {
  it('uses each reviewer’s latest verdict, ignoring comments', () => {
    expect(categorizePr(pr({ draft: true }), [])).toBe('draft');
    expect(categorizePr(pr(), [])).toBe('ready');
    expect(categorizePr(pr(), [review('a', 'CHANGES_REQUESTED'), review('a', 'COMMENTED')])).toBe('changes_requested');
    expect(categorizePr(pr(), [review('a', 'CHANGES_REQUESTED'), review('a', 'APPROVED')])).toBe('approved');
    expect(categorizePr(pr(), [review('a', 'APPROVED'), review('b', 'CHANGES_REQUESTED')])).toBe('changes_requested');
    expect(categorizePr(pr(), [review('a', 'APPROVED'), review('a', 'DISMISSED')])).toBe('ready');
  });

  it('is not approved while a requested reviewer has not answered', () => {
    const waiting = pr({ requested_reviewers: [{ login: 'b' }] as GithubPullRequest['requested_reviewers'] });
    expect(categorizePr(waiting, [review('a', 'APPROVED')])).toBe('ready');
  });
});

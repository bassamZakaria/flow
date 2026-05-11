import { describe, it, expect } from 'vitest';
import { isMyPr } from './my-prs';
import type { CategorizedPr, GithubReview, GithubReviewState } from '@/core/types/github';

interface PrOverrides {
  reviewers?: string[];
  author?: string;
  draft?: boolean;
  reviews?: Array<{ login: string; state: GithubReviewState }>;
}

function pr({
  reviewers = [],
  author = 'someone-else',
  draft = false,
  reviews = [],
}: PrOverrides = {}): CategorizedPr {
  const ghReviews: GithubReview[] = reviews.map((r, i) => ({
    id: i + 1,
    user: { login: r.login, avatar_url: '', html_url: '' },
    state: r.state,
    submitted_at: null,
  }));
  return {
    pr: {
      id: 1,
      number: 1,
      title: 't',
      html_url: 'https://github.com/o/r/pull/1',
      state: 'open',
      draft,
      user: { login: author, avatar_url: '', html_url: '' },
      assignees: [],
      requested_reviewers: reviewers.map((login) => ({ login, avatar_url: '', html_url: '' })),
      labels: [],
      created_at: '',
      updated_at: '',
      base: { ref: 'main', repo: { full_name: 'o/r' } },
      head: { ref: 'feat' },
      comments: 0,
    },
    reviews: ghReviews,
    category: 'ready',
    repo: 'o/r',
  };
}

describe('isMyPr', () => {
  it('matches when I am the author', () => {
    expect(isMyPr(pr({ author: 'me' }), 'me')).toBe(true);
  });
  it('matches when review is requested from me', () => {
    expect(isMyPr(pr({ reviewers: ['me'], author: 'someone-else' }), 'me')).toBe(true);
  });
  it('rejects drafts authored by others', () => {
    expect(isMyPr(pr({ author: 'someone-else', draft: true, reviewers: ['me'] }), 'me')).toBe(false);
  });
  it('keeps drafts authored by me', () => {
    expect(isMyPr(pr({ author: 'me', draft: true }), 'me')).toBe(true);
  });
  it('returns false without a login', () => {
    expect(isMyPr(pr({ author: 'me' }), '')).toBe(false);
  });
  it('is case-insensitive on logins', () => {
    expect(isMyPr(pr({ author: 'Me' }), 'me')).toBe(true);
    expect(isMyPr(pr({ reviewers: ['Me'], author: 'x' }), 'ME')).toBe(true);
  });
  it('returns false when neither author nor reviewer matches', () => {
    expect(isMyPr(pr({ author: 'a', reviewers: ['b', 'c'] }), 'me')).toBe(false);
  });
  it('excludes review-requested PRs I have already approved', () => {
    expect(
      isMyPr(
        pr({
          author: 'someone-else',
          reviewers: ['me'],
          reviews: [{ login: 'me', state: 'APPROVED' }],
        }),
        'me',
      ),
    ).toBe(false);
  });
  it('still surfaces review-requested PRs where I previously requested changes', () => {
    expect(
      isMyPr(
        pr({
          author: 'someone-else',
          reviewers: ['me'],
          reviews: [{ login: 'me', state: 'CHANGES_REQUESTED' }],
        }),
        'me',
      ),
    ).toBe(true);
  });
  it('ignores my COMMENTED reviews when deciding latest authoritative state', () => {
    expect(
      isMyPr(
        pr({
          author: 'someone-else',
          reviewers: ['me'],
          reviews: [
            { login: 'me', state: 'APPROVED' },
            { login: 'me', state: 'COMMENTED' },
          ],
        }),
        'me',
      ),
    ).toBe(false);
  });
  it('uses the latest authoritative review when there are multiple', () => {
    expect(
      isMyPr(
        pr({
          author: 'someone-else',
          reviewers: ['me'],
          reviews: [
            { login: 'me', state: 'APPROVED' },
            { login: 'me', state: 'CHANGES_REQUESTED' },
          ],
        }),
        'me',
      ),
    ).toBe(true);
  });
  it('does not consider reviews left by other people as approval-by-me', () => {
    expect(
      isMyPr(
        pr({
          author: 'someone-else',
          reviewers: ['me'],
          reviews: [{ login: 'someone-other', state: 'APPROVED' }],
        }),
        'me',
      ),
    ).toBe(true);
  });
});

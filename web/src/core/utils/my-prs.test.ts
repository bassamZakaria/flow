import { describe, it, expect } from 'vitest';
import { isMyPr } from './my-prs';
import type { CategorizedPr } from '@/core/types/github';

interface PrOverrides {
  reviewers?: string[];
  author?: string;
  draft?: boolean;
}

function pr({ reviewers = [], author = 'someone-else', draft = false }: PrOverrides = {}): CategorizedPr {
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
    reviews: [],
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
});

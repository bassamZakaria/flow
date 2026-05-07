import { GithubPullRequest, GithubReview, OrgRepoSummary, RepoPullData } from '@/core/types/github';

const GITHUB_API = 'https://api.github.com';

class GithubError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'GithubError';
  }
}

async function ghFetch<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`${GITHUB_API}${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) {
    let message = `GitHub ${res.status}`;
    try {
      const body = (await res.json()) as { message?: string };
      if (body.message) message = body.message;
    } catch {
      // ignore parse errors
    }
    throw new GithubError(res.status, message);
  }
  return (await res.json()) as T;
}

export async function fetchOpenPulls(repo: string, token: string): Promise<GithubPullRequest[]> {
  return ghFetch<GithubPullRequest[]>(
    `/repos/${repo}/pulls?state=open&per_page=100&sort=updated&direction=desc`,
    token,
  );
}

export async function fetchOrgReposDetailed(org: string, token: string): Promise<OrgRepoSummary[]> {
  const collected: OrgRepoSummary[] = [];
  for (let page = 1; page <= 10; page++) {
    const batch = await ghFetch<OrgRepoSummary[]>(
      `/orgs/${org}/repos?per_page=100&page=${page}&sort=pushed&direction=desc`,
      token,
    );
    collected.push(...batch);
    if (batch.length < 100) break;
  }
  return collected;
}

/**
 * Used by the dashboard hook to expand a stored org-entry into its repo list.
 * Skips archived/disabled repos so they don't pollute the open-PR view.
 */
export async function fetchOrgRepos(org: string, token: string): Promise<string[]> {
  const detailed = await fetchOrgReposDetailed(org, token);
  return detailed.filter((r) => !r.archived && !r.disabled).map((r) => r.full_name);
}

export async function fetchReviews(repo: string, prNumber: number, token: string): Promise<GithubReview[]> {
  return ghFetch<GithubReview[]>(`/repos/${repo}/pulls/${prNumber}/reviews?per_page=100`, token);
}

export async function fetchRepoPullData(repo: string, token: string): Promise<RepoPullData> {
  try {
    const pulls = await fetchOpenPulls(repo, token);
    const reviewLists = await Promise.all(
      pulls.map((pr) => fetchReviews(repo, pr.number, token).catch(() => [] as GithubReview[])),
    );
    const reviewsByPr: Record<number, GithubReview[]> = {};
    pulls.forEach((pr, i) => {
      reviewsByPr[pr.number] = reviewLists[i];
    });
    return { repo, pulls, reviewsByPr };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return { repo, pulls: [], reviewsByPr: {}, error: message };
  }
}

export async function fetchAuthenticatedUser(token: string): Promise<{ login: string }> {
  return ghFetch<{ login: string }>(`/user`, token);
}

export { GithubError };

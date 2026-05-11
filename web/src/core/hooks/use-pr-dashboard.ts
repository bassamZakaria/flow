import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchRepoPullData, fetchOrgRepos } from '@/core/api/github';
import { categorizePr } from '@/core/utils/categorize-pr';
import { isOrgEntry } from '@/core/utils/pr-dashboard-settings';
import { CategorizedPr, RepoPullData } from '@/core/types/github';

export interface PrDashboardData {
  byRepo: RepoPullData[];
  prs: CategorizedPr[];
  errors: Array<{ repo: string; error: string }>;
  totalRepos: number;
  failedRepos: number;
  /** Number of GitHub orgs whose repo lists were expanded into the dashboard. */
  resolvedOrgs: number;
}

async function resolveEntries(entries: string[], token: string): Promise<{
  repos: string[];
  orgErrors: Array<{ repo: string; error: string }>;
  resolvedOrgs: number;
}> {
  const repos = new Set<string>();
  const orgErrors: Array<{ repo: string; error: string }> = [];
  let resolvedOrgs = 0;

  for (const entry of entries) {
    if (isOrgEntry(entry)) {
      try {
        const orgRepos = await fetchOrgRepos(entry, token);
        orgRepos.forEach((r) => repos.add(r));
        resolvedOrgs += 1;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        orgErrors.push({ repo: entry, error: `Org "${entry}": ${message}` });
      }
    } else {
      repos.add(entry);
    }
  }

  return { repos: Array.from(repos), orgErrors, resolvedOrgs };
}

export function usePrDashboard(token: string, entries: string[]) {
  const enabled = entries.length > 0;

  const query = useQuery({
    queryKey: ['pr-dashboard', token ? 'token-set' : 'no-token', [...entries].sort().join(',')],
    enabled,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    // The hook fans out to GitHub per repo. Once /focus mounts the rail,
    // it stays in the DOM all day; refetching on every window focus is a
    // free thrash on a multi-org workspace.
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<{ byRepo: RepoPullData[]; orgErrors: Array<{ repo: string; error: string }>; resolvedOrgs: number }> => {
      const { repos, orgErrors, resolvedOrgs } = await resolveEntries(entries, token);
      const byRepo = await Promise.all(repos.map((repo) => fetchRepoPullData(repo, token)));
      return { byRepo, orgErrors, resolvedOrgs };
    },
  });

  const data: PrDashboardData | undefined = useMemo(() => {
    if (!query.data) return undefined;
    const prs: CategorizedPr[] = [];
    const errors: Array<{ repo: string; error: string }> = [...query.data.orgErrors];
    for (const repoData of query.data.byRepo) {
      if (repoData.error) errors.push({ repo: repoData.repo, error: repoData.error });
      for (const pr of repoData.pulls) {
        const reviews = repoData.reviewsByPr[pr.number] ?? [];
        prs.push({
          pr,
          reviews,
          repo: repoData.repo,
          category: categorizePr(pr, reviews),
        });
      }
    }
    prs.sort((a, b) => (a.pr.updated_at > b.pr.updated_at ? -1 : 1));
    return {
      byRepo: query.data.byRepo,
      prs,
      errors,
      totalRepos: query.data.byRepo.length,
      failedRepos: errors.length,
      resolvedOrgs: query.data.resolvedOrgs,
    };
  }, [query.data]);

  return {
    data,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error as Error | null,
    refetch: query.refetch,
    dataUpdatedAt: query.dataUpdatedAt,
    enabled,
  };
}

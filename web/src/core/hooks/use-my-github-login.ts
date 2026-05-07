import { useQuery } from '@tanstack/react-query';
import { fetchAuthenticatedUser } from '@/core/api/github';

export function useMyGithubLogin(token: string) {
  return useQuery<string>({
    queryKey: ['my-github-login', token ? 'token-set' : 'no-token'],
    queryFn: async () => (await fetchAuthenticatedUser(token)).login,
    enabled: !!token,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
  });
}

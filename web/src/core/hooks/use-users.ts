import { useQuery } from '@tanstack/react-query';
import { usersApi } from '@/core/api/endpoints/users.api';

export function useUsers() {
  return useQuery({
    queryKey: ['users'],
    queryFn: () => usersApi.list({ pageSize: 100 }),
    staleTime: 60_000,
  });
}

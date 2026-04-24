import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { allowlistsApi } from '@/core/api/endpoints/allowlists.api';
import type { AllowlistResourceType } from '@/core/types/allowlist';

function key(type: AllowlistResourceType, uuid: string) {
  return ['allowlist', type, uuid] as const;
}

export function useAllowlist(type: AllowlistResourceType, uuid: string | undefined) {
  return useQuery({
    queryKey: key(type, uuid ?? ''),
    queryFn: () => allowlistsApi.list(type, uuid!),
    enabled: !!uuid,
  });
}

export function useAddAllowlistDomain(type: AllowlistResourceType, uuid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (domain: string) => allowlistsApi.add(type, uuid, domain),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: key(type, uuid), refetchType: 'all' });
    },
  });
}

export function useRemoveAllowlistDomain(type: AllowlistResourceType, uuid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (domainUuid: string) => allowlistsApi.remove(type, uuid, domainUuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: key(type, uuid), refetchType: 'all' });
    },
  });
}

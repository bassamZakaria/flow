import { apiClient } from '@/core/api/client';
import type { AllowlistDomain, AllowlistResourceType } from '@/core/types/allowlist';

function basePath(type: AllowlistResourceType, uuid: string): string {
  const segment = type.toLowerCase() + 's';
  return `/${segment}/${uuid}/allowlist`;
}

export const allowlistsApi = {
  list: (type: AllowlistResourceType, uuid: string) =>
    apiClient.get<{ domains: AllowlistDomain[] }>(basePath(type, uuid)),
  add: (type: AllowlistResourceType, uuid: string, domain: string) =>
    apiClient.post<AllowlistDomain>(basePath(type, uuid), { domain }),
  remove: (type: AllowlistResourceType, uuid: string, domainUuid: string) =>
    apiClient.delete<{ ok: true }>(`${basePath(type, uuid)}/${domainUuid}`),
};

import { useQuery } from '@tanstack/react-query';
import { auditApi } from '@/core/api/endpoints/audit.api';
import type { AuditLogFilters } from '@/core/types/audit';

export function useAuditLog(workspaceUuid: string | undefined, filters: AuditLogFilters) {
  return useQuery({
    queryKey: ['audit-log', workspaceUuid, filters],
    queryFn: () => auditApi.list(workspaceUuid!, filters),
    enabled: !!workspaceUuid,
    placeholderData: (prev) => prev,
  });
}

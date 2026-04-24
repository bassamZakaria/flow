import { apiClient } from '@/core/api/client';
import type { AuditLogPage, AuditLogFilters } from '@/core/types/audit';

export const auditApi = {
  list: (workspaceUuid: string, filters: AuditLogFilters = {}) =>
    apiClient.get<AuditLogPage>(
      `/workspaces/${workspaceUuid}/audit-log`,
      filters as Record<string, unknown>,
    ),
};

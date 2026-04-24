export interface AuditLogEntry {
  uuid: string;
  workspaceUuid: string | null;
  actorUserUuid: string | null;
  action: string;
  resourceType: string | null;
  resourceUuid: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface AuditLogPage {
  items: AuditLogEntry[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AuditLogFilters {
  actorUserUuid?: string;
  action?: string;
  resourceType?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}
